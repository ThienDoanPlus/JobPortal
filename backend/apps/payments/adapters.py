import hashlib
import hmac
import uuid
from abc import ABC, abstractmethod
from urllib.parse import urlencode

import requests
from django.conf import settings

from apps.payments.models import Transaction


def sign_webhook_payload(raw_body: bytes) -> str:
    secret = settings.PAYMENT_WEBHOOK_SECRET.encode('utf-8')
    return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


def verify_webhook_signature(raw_body: bytes, provided_signature: str) -> bool:
    if not provided_signature:
        return False
    expected = sign_webhook_payload(raw_body)
    return hmac.compare_digest(expected, provided_signature.strip())


class PaymentAdapter(ABC):
    provider_code: str = ''

    @abstractmethod
    def create_payment(self, txn: Transaction) -> dict:
        """Return payment_url, instructions, and provider_mode."""


class CashPaymentAdapter(PaymentAdapter):
    provider_code = Transaction.PaymentMethod.CASH

    def create_payment(self, txn: Transaction) -> dict:
        return {
            'payment_url': None,
            'provider_mode': 'CASH_MANUAL',
            'instructions': (
                f'Mã đơn hàng: {txn.transaction_code}. Số tiền: {txn.amount:,.0f} VNĐ. '
                f'Vui lòng thanh toán trực tiếp để Quản trị viên xác nhận và kích hoạt gói "{txn.package.name}".'
            ),
        }


class MoMoPaymentAdapter(PaymentAdapter):
    provider_code = Transaction.PaymentMethod.MOMO

    def create_payment(self, txn: Transaction) -> dict:
        partner_code = settings.MOMO_PARTNER_CODE
        access_key = settings.MOMO_ACCESS_KEY
        secret_key = settings.MOMO_SECRET_KEY

        ipn_url = f'{settings.PUBLIC_BASE_URL}/api/payments/webhook/momo/'
        redirect_url = f'{settings.PUBLIC_BASE_URL}/api/payments/return/momo/'

        if partner_code and access_key and secret_key:
            request_id = str(uuid.uuid4())
            amount_str = str(int(txn.amount))
            order_info = f'Thanh toan {txn.package.name} ({txn.transaction_code})'
            raw_sig = (
                f'accessKey={access_key}&amount={amount_str}&extraData='
                f'&ipnUrl={ipn_url}&orderId={txn.transaction_code}&orderInfo={order_info}'
                f'&partnerCode={partner_code}&redirectUrl={redirect_url}'
                f'&requestId={request_id}&requestType=captureWallet'
            )
            signature = hmac.new(secret_key.encode('utf-8'), raw_sig.encode('utf-8'), hashlib.sha256).hexdigest()
            payload = {
                'partnerCode': partner_code,
                'accessKey': access_key,
                'requestId': request_id,
                'amount': amount_str,
                'orderId': txn.transaction_code,
                'orderInfo': order_info,
                'redirectUrl': redirect_url,
                'ipnUrl': ipn_url,
                'extraData': '',
                'requestType': 'captureWallet',
                'signature': signature,
                'lang': 'vi',
            }
            try:
                resp = requests.post(settings.MOMO_ENDPOINT, json=payload, timeout=10)
                data = resp.json()
                if data.get('payUrl'):
                    return {
                        'payment_url': data['payUrl'],
                        'provider_mode': 'MOMO_SANDBOX_LIVE',
                        'instructions': 'Chuyển hướng sang cổng thanh toán MoMo Sandbox.',
                    }
            except Exception:
                pass

        qs = urlencode({'code': txn.transaction_code, 'amount': int(txn.amount)})
        return {
            'payment_url': f'{settings.PUBLIC_BASE_URL}/sandbox/momo/checkout?{qs}',
            'provider_mode': 'SANDBOX_ADAPTER',
            'instructions': f'Cổng MoMo Sandbox sẵn sàng. Webhook IPN: {ipn_url}',
        }


class StripePaymentAdapter(PaymentAdapter):
    provider_code = Transaction.PaymentMethod.STRIPE

    def create_payment(self, txn: Transaction) -> dict:
        ipn_url = f'{settings.PUBLIC_BASE_URL}/api/payments/webhook/stripe/'
        if settings.STRIPE_SECRET_KEY:
            try:
                resp = requests.post(
                    'https://api.stripe.com/v1/checkout/sessions',
                    auth=(settings.STRIPE_SECRET_KEY, ''),
                    data={
                        'mode': 'payment',
                        'success_url': f'{settings.PUBLIC_BASE_URL}/api/payments/return/stripe/?status=success&code={txn.transaction_code}',
                        'cancel_url': f'{settings.PUBLIC_BASE_URL}/api/payments/return/stripe/?status=cancel&code={txn.transaction_code}',
                        'client_reference_id': txn.transaction_code,
                        'line_items[0][price_data][currency]': 'vnd',
                        'line_items[0][price_data][unit_amount]': str(int(txn.amount)),
                        'line_items[0][price_data][product_data][name]': txn.package.name,
                        'line_items[0][quantity]': '1',
                    },
                    timeout=10,
                )
                data = resp.json()
                if data.get('url'):
                    return {
                        'payment_url': data['url'],
                        'provider_mode': 'STRIPE_SANDBOX_LIVE',
                        'instructions': 'Chuyển hướng sang cổng thanh toán Stripe Checkout Sandbox.',
                    }
            except Exception:
                pass

        qs = urlencode({'code': txn.transaction_code, 'amount': int(txn.amount)})
        return {
            'payment_url': f'{settings.PUBLIC_BASE_URL}/sandbox/stripe/checkout?{qs}',
            'provider_mode': 'SANDBOX_ADAPTER',
            'instructions': f'Cổng Stripe Sandbox sẵn sàng. Webhook: {ipn_url}',
        }


class PayPalPaymentAdapter(PaymentAdapter):
    provider_code = Transaction.PaymentMethod.PAYPAL

    def create_payment(self, txn: Transaction) -> dict:
        qs = urlencode({'code': txn.transaction_code, 'amount': int(txn.amount)})
        return {
            'payment_url': f'{settings.PUBLIC_BASE_URL}/sandbox/paypal/checkout?{qs}',
            'provider_mode': 'SANDBOX_ADAPTER',
            'instructions': 'Cổng PayPal Sandbox sẵn sàng (Adapter Pattern).',
        }


class ZaloPayPaymentAdapter(PaymentAdapter):
    provider_code = Transaction.PaymentMethod.ZALOPAY

    def create_payment(self, txn: Transaction) -> dict:
        qs = urlencode({'code': txn.transaction_code, 'amount': int(txn.amount)})
        return {
            'payment_url': f'{settings.PUBLIC_BASE_URL}/sandbox/zalopay/checkout?{qs}',
            'provider_mode': 'SANDBOX_ADAPTER',
            'instructions': 'Cổng ZaloPay Sandbox sẵn sàng (Adapter Pattern).',
        }


ADAPTER_REGISTRY: dict[str, PaymentAdapter] = {
    Transaction.PaymentMethod.CASH: CashPaymentAdapter(),
    Transaction.PaymentMethod.MOMO: MoMoPaymentAdapter(),
    Transaction.PaymentMethod.STRIPE: StripePaymentAdapter(),
    Transaction.PaymentMethod.PAYPAL: PayPalPaymentAdapter(),
    Transaction.PaymentMethod.ZALOPAY: ZaloPayPaymentAdapter(),
}


def get_payment_adapter(method: str) -> PaymentAdapter:
    adapter = ADAPTER_REGISTRY.get((method or '').upper())
    if not adapter:
        raise ValueError(f'Phương thức thanh toán không được hỗ trợ: {method}')
    return adapter
