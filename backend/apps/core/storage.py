import os
import uuid
from pathlib import Path
from django.conf import settings
from rest_framework.exceptions import ValidationError

IMAGE_ALLOWED_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp'}
IMAGE_ALLOWED_CONTENT_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB (SRS 2.3)

CV_ALLOWED_EXTENSIONS = {'.pdf', '.jpg', '.jpeg', '.png'}
CV_ALLOWED_CONTENT_TYPES = {'application/pdf', 'image/jpeg', 'image/png'}
MAX_CV_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB (SRS 2.3)


def validate_image_file(file_obj, field_label='Ảnh'):
    if not file_obj:
        raise ValidationError(f'{field_label} là bắt buộc.')

    ext = Path(file_obj.name or '').suffix.lower()
    if ext not in IMAGE_ALLOWED_EXTENSIONS:
        raise ValidationError(
            f'{field_label} chỉ chấp nhận định dạng: .jpg, .jpeg, .png, .webp.'
        )

    content_type = getattr(file_obj, 'content_type', '') or ''
    if content_type and content_type.lower() not in IMAGE_ALLOWED_CONTENT_TYPES:
        raise ValidationError(f'MIME type của {field_label} không hợp lệ ({content_type}).')

    if file_obj.size > MAX_IMAGE_SIZE_BYTES:
        raise ValidationError(f'Dung lượng {field_label} vượt quá giới hạn tối đa 2 MB.')


def validate_cv_file(file_obj):
    if not file_obj:
        raise ValidationError('Tệp CV là bắt buộc.')

    ext = Path(file_obj.name or '').suffix.lower()
    if ext not in CV_ALLOWED_EXTENSIONS:
        raise ValidationError('CV chỉ chấp nhận định dạng: .pdf, .jpg, .jpeg, .png.')

    content_type = getattr(file_obj, 'content_type', '') or ''
    if content_type and content_type.lower() not in CV_ALLOWED_CONTENT_TYPES:
        raise ValidationError(f'MIME type của tệp CV không hợp lệ ({content_type}).')

    if file_obj.size > MAX_CV_SIZE_BYTES:
        raise ValidationError('Dung lượng tệp CV vượt quá giới hạn tối đa 5 MB.')


def _is_cloudinary_configured() -> bool:
    return bool(
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    )


def upload_media_file(file_obj, folder: str, is_cv: bool = False) -> str:
    """
    Upload Avatar/Logo/CV to Cloudinary (auto-resize max 800x800 for images,
    resource_type='auto' for CVs). Falls back to local MEDIA_ROOT storage
    when Cloudinary credentials are not configured in environment.
    """
    if is_cv:
        validate_cv_file(file_obj)
    else:
        validate_image_file(file_obj, 'Logo doanh nghiệp' if folder == 'logos' else 'Ảnh đại diện')

    if _is_cloudinary_configured():
        import cloudinary
        import cloudinary.uploader

        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )
        upload_kwargs = {
            'folder': folder,
            'resource_type': 'auto' if is_cv else 'image',
            'unique_filename': True,
        }
        if not is_cv:
            upload_kwargs['transformation'] = [{'width': 800, 'height': 800, 'crop': 'limit'}]

        result = cloudinary.uploader.upload(file_obj, **upload_kwargs)
        return result['secure_url']

    # Local media fallback (e.g., local test/dev before Cloudinary keys are added)
    ext = Path(file_obj.name or '').suffix.lower() or ('.pdf' if is_cv else '.png')
    target_dir = Path(settings.MEDIA_ROOT) / folder
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f'{uuid.uuid4().hex}{ext}'
    dest_path = target_dir / filename

    if hasattr(file_obj, 'seek'):
        file_obj.seek(0)
    with open(dest_path, 'wb') as out:
        for chunk in file_obj.chunks() if hasattr(file_obj, 'chunks') else [file_obj.read()]:
            out.write(chunk)

    return f'{settings.MEDIA_URL}{folder}/{filename}'
