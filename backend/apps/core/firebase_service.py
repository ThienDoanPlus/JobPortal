import base64
import json
import logging
import os
from datetime import datetime, timezone as dt_timezone

from django.conf import settings
from django.utils import timezone

from apps.accounts.models import EmployerProfile
from apps.payments.models import Transaction

logger = logging.getLogger(__name__)

_firebase_app = None
_firestore_client = None
_init_attempted = False


def _load_service_account_dict() -> dict | None:
    raw_json = getattr(settings, 'FIREBASE_CREDENTIALS_JSON', '').strip()
    if raw_json:
        try:
            if raw_json.startswith('{'):
                return json.loads(raw_json)
            decoded = base64.b64decode(raw_json).decode('utf-8')
            return json.loads(decoded)
        except Exception as exc:
            logger.warning('Invalid FIREBASE_CREDENTIALS_JSON: %s', exc)
            return None

    cred_path = getattr(settings, 'FIREBASE_CREDENTIALS_PATH', '').strip()
    if cred_path and os.path.exists(cred_path):
        try:
            with open(cred_path, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as exc:
            logger.warning('Failed to read FIREBASE_CREDENTIALS_PATH (%s): %s', cred_path, exc)
            return None

    return None


def _ensure_initialized() -> bool:
    global _firebase_app, _firestore_client, _init_attempted
    if _firestore_client is not None:
        return True
    if _init_attempted:
        return False

    _init_attempted = True
    service_account = _load_service_account_dict()
    if not service_account:
        return False

    try:
        if firebase_admin._apps:
            _firebase_app = firebase_admin.get_app()
        else:
            cred = credentials.Certificate(service_account)
            _firebase_app = firebase_admin.initialize_app(cred)
        _firestore_client = firestore.client(app=_firebase_app)
        return True
    except Exception as exc:
        logger.warning('Firebase Admin SDK initialization skipped/failed: %s', exc)
        return False


def is_firebase_enabled() -> bool:
    return _ensure_initialized()


def create_firebase_custom_token(user) -> str | None:
    """
    Generate a Firebase Custom Auth Token for the OAuth2-authenticated Django user.
    UID = str(user.id), custom claims include role & username for Firestore Security Rules.
    """
    if not _ensure_initialized():
        return None
    try:
        claims = {
            'role': user.role,
            'username': user.username,
            'is_admin': bool(user.role == 'ADMIN' or user.is_superuser),
        }
        token_bytes = firebase_auth.create_custom_token(str(user.id), developer_claims=claims, app=_firebase_app)
        return token_bytes.decode('utf-8') if isinstance(token_bytes, bytes) else str(token_bytes)
    except Exception as exc:
        logger.warning('Failed to create Firebase custom token for user %s: %s', user.id, exc)
        return None


def push_user_notification(
    user_id: int,
    notif_type: str,
    title: str,
    body: str,
    data: dict | None = None,
) -> bool:
    """
    Feature 2: Push a realtime notification document to:
      notifications/{user_id}/items/{auto_id}
    """
    if not _ensure_initialized():
        return False
    try:
        now = datetime.now(dt_timezone.utc)
        doc_ref = (
            _firestore_client.collection('notifications')
            .document(str(user_id))
            .collection('items')
            .document()
        )
        doc_ref.set(
            {
                'type': notif_type,
                'title': title,
                'body': body,
                'data': data or {},
                'is_read': False,
                'created_at': now,
                'created_at_iso': timezone.now().isoformat(),
            }
        )
        return True
    except Exception as exc:
        logger.warning('Failed to push notification to user %s: %s', user_id, exc)
        return False


def sync_payment_status(txn, activated_until=None) -> bool:
    """
    Feature 3: Sync realtime transaction status to:
      payments/{transaction_code}
    Allows PaymentScreen to immediately update when Webhook or Admin CASH confirm completes.
    """
    if not _ensure_initialized():
        return False
    try:
        now = datetime.now(dt_timezone.utc)
        _firestore_client.collection('payments').document(txn.transaction_code).set(
            {
                'transaction_id': txn.id,
                'transaction_code': txn.transaction_code,
                'user_id': str(txn.user_id),
                'package_name': txn.package.name if txn.package_id else '',
                'payment_method': txn.payment_method,
                'amount': float(txn.amount),
                'status': txn.status,
                'activated_until': activated_until.isoformat() if activated_until else None,
                'updated_at': now,
                'updated_at_iso': timezone.now().isoformat(),
            },
            merge=True,
        )
        return True
    except Exception as exc:
        logger.warning('Failed to sync payment %s to Firestore: %s', txn.transaction_code, exc)
        return False


def sync_admin_counters() -> bool:
    """
    Feature 4: Sync live Admin badge counts (pending_employers, pending_cash_txns) to:
      admin_counters/summary
    """
    if not _ensure_initialized():
        return False
    try:
        pending_employers = EmployerProfile.objects.filter(
            approval_status=EmployerProfile.ApprovalStatus.PENDING
        ).count()
        pending_cash_txns = Transaction.objects.filter(
            payment_method=Transaction.PaymentMethod.CASH,
            status=Transaction.Status.PENDING,
        ).count()

        _firestore_client.collection('admin_counters').document('summary').set(
            {
                'pending_employers': pending_employers,
                'pending_cash_txns': pending_cash_txns,
                'updated_at': datetime.now(dt_timezone.utc),
                'updated_at_iso': timezone.now().isoformat(),
            },
            merge=True,
        )
        return True
    except Exception as exc:
        logger.warning('Failed to sync admin counters to Firestore: %s', exc)
        return False


def ensure_chat_room(application) -> dict:
    """
    Feature 1: Build/ensure Firestore 1-on-1 chat room metadata for an Application at:
      chats/{application_id}
    participant_ids strictly contains [str(candidate_user_id), str(employer_user_id)].
    """
    candidate_user = application.candidate.user
    employer_profile = application.job.employer
    employer_user = employer_profile.user

    room_payload = {
        'room_id': str(application.id),
        'application_id': application.id,
        'job_id': application.job_id,
        'job_title': application.job.title,
        'company_name': employer_profile.company_name,
        'candidate_user_id': str(candidate_user.id),
        'candidate_name': candidate_user.full_name or candidate_user.username,
        'candidate_avatar_url': candidate_user.avatar_url or '',
        'employer_user_id': str(employer_user.id),
        'employer_name': employer_profile.company_name,
        'employer_logo_url': employer_profile.company_logo_url or '',
        'participant_ids': [str(candidate_user.id), str(employer_user.id)],
        'application_status': application.status,
    }

    if _ensure_initialized():
        try:
            doc_ref = _firestore_client.collection('chats').document(str(application.id))
            snap = doc_ref.get()
            now = datetime.now(dt_timezone.utc)
            write_data = {**room_payload, 'updated_at': now}
            if not snap.exists:
                write_data['created_at'] = now
                write_data['last_message'] = ''
                write_data['last_sender_id'] = ''
            doc_ref.set(write_data, merge=True)
        except Exception as exc:
            logger.warning('Failed to ensure chat room %s in Firestore: %s', application.id, exc)

    return room_payload
