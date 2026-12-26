import json
import uuid
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.firebase_service import (
    push_user_notification,
    sync_admin_counters,
    sync_payment_status,
)
from apps.core.permissions import IsAdminRole, IsCandidateOrApprovedEmployer
from apps.payments.adapters import get_payment_adapter, verify_webhook_signature
from apps.payments.models import ServicePackage, Transaction
from apps.payments.serializers import (
    PaymentCreateSerializer,
    ServicePackageSerializer,
    TransactionSerializer,
)
from apps.payments.services import activate_transaction_atomic


class PackageListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    pagination_class = None
    serializer_class = ServicePackageSerializer

    def get_queryset(self):
        qs = ServicePackage.objects.filter(is_active=True)
        pkg_type = (self.request.query_params.get('package_type') or '').strip().upper()
        if pkg_type in ('FEATURED_JOB', 'PRIORITY_PROFILE'):
            qs = qs.filter(package_type=pkg_type)
        return qs


class AdminPackageViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    pagination_class = None
    serializer_class = ServicePackageSerializer
    queryset = ServicePackage.objects.all()

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.transactions.exists():
            instance.is_active = False
            instance.save(update_fields=['is_active'])
            return Response(
                {
                    'soft_deleted': True,
                    'detail': 'Gói dịch vụ đã phát sinh giao dịch nên đã chuyển sang trạng thái ngừng hoạt động.',
                    'package': ServicePackageSerializer(instance).data,
                },
                status=status.HTTP_200_OK,
            )
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TransactionListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    pagination_class = None
    serializer_class = TransactionSerializer

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Transaction.objects.none()
        qs = Transaction.objects.select_related('user', 'package', 'target_job', 'confirmed_by')
        user = self.request.user
        if user.role != 'ADMIN' and not user.is_superuser:
            qs = qs.filter(user=user)

        status_param = (self.request.query_params.get('status') or '').strip().upper()
        if status_param in ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED'):
            qs = qs.filter(status=status_param)

        method_param = (self.request.query_params.get('payment_method') or '').strip().upper()
        if method_param in ('CASH', 'MOMO', 'STRIPE', 'PAYPAL', 'ZALOPAY'):
            qs = qs.filter(payment_method=method_param)

        from_date = self.request.query_params.get('from_date')
        if from_date:
            qs = qs.filter(created_at__date__gte=from_date)
        to_date = self.request.query_params.get('to_date')
        if to_date:
            qs = qs.filter(created_at__date__lte=to_date)

        return qs.order_by('-created_at')


class PaymentCreateView(APIView):
    permission_classes = [IsCandidateOrApprovedEmployer]

    def post(self, request):
        serializer = PaymentCreateSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        package = serializer.validated_data['package']
        payment_method = serializer.validated_data['payment_method']
        target_job = serializer.validated_data.get('target_job')

        txn_code = f'TXN{timezone.now().strftime("%Y%m%d%H%M%S")}{uuid.uuid4().hex[:6].upper()}'
        txn = Transaction.objects.create(
            transaction_code=txn_code,
            user=request.user,
            package=package,
            target_job=target_job,
            amount=package.price,
            payment_method=payment_method,
            status=Transaction.Status.PENDING,
        )

        adapter = get_payment_adapter(payment_method)
        init_result = adapter.create_payment(txn)

        sync_payment_status(txn)
        if payment_method == Transaction.PaymentMethod.CASH:
            sync_admin_counters()

        return Response(
            {
                'transaction': TransactionSerializer(txn).data,
                'payment_url': init_result['payment_url'],
                'provider_mode': init_result['provider_mode'],
                'instructions': init_result['instructions'],
            },
            status=status.HTTP_201_CREATED,
        )


class PaymentWebhookView(APIView):
    """
    POST /api/payments/webhook/<provider>/
    BR-38 & BR-39: Nhận IPN/Webhook từ MoMo/Stripe/PayPal/ZaloPay qua Ngrok,
    xác thực chữ ký HMAC-SHA256, lưu gateway_raw_response và kích hoạt gói dịch vụ nếu SUCCESS.
    Tuyệt đối không kích hoạt gói khi CANCELLED / FAILED.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, provider):
        provider_upper = (provider or '').strip().upper()
        if provider_upper not in ('MOMO', 'STRIPE', 'PAYPAL', 'ZALOPAY'):
            return Response({'detail': 'Cổng thanh toán không hợp lệ.'}, status=status.HTTP_400_BAD_REQUEST)

        raw_body = request.body or b''
        signature = request.headers.get('X-Webhook-Signature', '') or request.headers.get('X-Signature', '')
        if not verify_webhook_signature(raw_body, signature):
            return Response(
                {'detail': 'Chữ ký Webhook (HMAC Signature) không hợp lệ.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            payload = json.loads(raw_body.decode('utf-8')) if raw_body else request.data
        except json.JSONDecodeError:
            return Response({'detail': 'Payload JSON không hợp lệ.'}, status=status.HTTP_400_BAD_REQUEST)

        txn_code = payload.get('transaction_code') or payload.get('orderId') or payload.get('client_reference_id')
        outcome = str(payload.get('status') or '').strip().upper()
        gateway_trans_id = str(payload.get('gateway_trans_id') or payload.get('transId') or '')

        if not txn_code:
            return Response({'detail': 'Thiếu mã giao dịch transaction_code.'}, status=status.HTTP_400_BAD_REQUEST)

        txn = get_object_or_404(Transaction, transaction_code=txn_code)
        if txn.payment_method != provider_upper:
            return Response(
                {'detail': 'Cổng thanh toán không khớp với phương thức của giao dịch.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if outcome == Transaction.Status.SUCCESS:
            updated_txn, activated_until = activate_transaction_atomic(
                txn_id=txn.id,
                gateway_trans_id=gateway_trans_id or f'{provider_upper}_{uuid.uuid4().hex[:8].upper()}',
                raw_response=payload,
            )
            return Response(
                {
                    'detail': 'Thanh toán thành công và đã kích hoạt gói dịch vụ.',
                    'activated_until': activated_until,
                    'transaction': TransactionSerializer(updated_txn).data,
                }
            )

        if outcome in (Transaction.Status.FAILED, Transaction.Status.CANCELLED):
            if txn.status == Transaction.Status.PENDING:
                txn.status = outcome
                txn.gateway_trans_id = gateway_trans_id or txn.gateway_trans_id
                txn.gateway_raw_response = payload
                txn.save(update_fields=['status', 'gateway_trans_id', 'gateway_raw_response', 'updated_at'])
                sync_payment_status(txn)
                push_user_notification(
                    user_id=txn.user_id,
                    notif_type='PAYMENT_UPDATED',
                    title=f'Giao dịch {txn.status}',
                    body=f'Đơn hàng {txn.transaction_code} không thành công ({txn.status}). Gói dịch vụ chưa được kích hoạt.',
                    data={'transaction_code': txn.transaction_code, 'status': txn.status},
                )
            return Response(
                {
                    'detail': f'Giao dịch được ghi nhận trạng thái {txn.status}. Không kích hoạt gói dịch vụ.',
                    'transaction': TransactionSerializer(txn).data,
                }
            )

        return Response(
            {'detail': 'Trạng thái webhook phải là SUCCESS, FAILED hoặc CANCELLED.'},
            status=status.HTTP_400_BAD_REQUEST,
        )


class AdminConfirmCashTransactionView(APIView):
    """BR-17: Admin xác nhận giao dịch tiền mặt (CASH PENDING -> SUCCESS + kích hoạt gói atomic)."""
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        txn = get_object_or_404(Transaction, pk=pk)
        if txn.payment_method != Transaction.PaymentMethod.CASH:
            return Response(
                {'detail': 'Chỉ áp dụng xác nhận thủ công cho giao dịch thanh toán Tiền mặt (CASH).'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if txn.status != Transaction.Status.PENDING:
            return Response(
                {'detail': f'Giao dịch đang ở trạng thái {txn.status}, không thể xác nhận thu tiền.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        receipt_note = str(request.data.get('receipt_note') or 'Admin đã xác nhận thu tiền mặt trực tiếp').strip()
        updated_txn, activated_until = activate_transaction_atomic(
            txn_id=txn.id,
            confirmed_by=request.user,
            gateway_trans_id=f'CASH_{txn.id}_{timezone.now().strftime("%Y%m%d%H%M")}',
            raw_response={'confirmed_by': request.user.username, 'receipt_note': receipt_note},
        )
        return Response(
            {
                'detail': 'Đã xác nhận thanh toán tiền mặt và kích hoạt gói dịch vụ thành công.',
                'activated_until': activated_until,
                'transaction': TransactionSerializer(updated_txn).data,
            }
        )
