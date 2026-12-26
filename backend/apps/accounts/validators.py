import re
from django.core.exceptions import ValidationError


class StrongPasswordValidator:
    """
    Chuẩn bảo mật mật khẩu (OWASP + BR-01 mở rộng):
    - Tối thiểu 8 ký tự
    - Có ít nhất 1 chữ cái viết hoa (A-Z)
    - Có ít nhất 1 chữ cái viết thường (a-z)
    - Có ít nhất 1 chữ số (0-9)
    - Có ít nhất 1 ký tự đặc biệt (ví dụ: !@#$%^&*...)
    - Không chứa khoảng trắng
    """

    def validate(self, password, user=None):
        errors = []
        if len(password) < 8:
            errors.append('Mật khẩu phải có tối thiểu 8 ký tự.')
        if re.search(r'\s', password):
            errors.append('Mật khẩu không được chứa khoảng trắng.')
        if not re.search(r'[A-Z]', password):
            errors.append('Mật khẩu phải có ít nhất 1 chữ cái viết hoa (A–Z).')
        if not re.search(r'[a-z]', password):
            errors.append('Mật khẩu phải có ít nhất 1 chữ cái viết thường (a–z).')
        if not re.search(r'\d', password):
            errors.append('Mật khẩu phải có ít nhất 1 chữ số (0–9).')
        if not re.search(r'[^A-Za-z0-9\s]', password):
            errors.append('Mật khẩu phải có ít nhất 1 ký tự đặc biệt (ví dụ: !@#$%^&*).')

        if errors:
            raise ValidationError(errors, code='password_too_weak')

    def get_help_text(self):
        return (
            'Mật khẩu phải có tối thiểu 8 ký tự, bao gồm chữ hoa, chữ thường, '
            'chữ số, ký tự đặc biệt và không chứa khoảng trắng.'
        )
