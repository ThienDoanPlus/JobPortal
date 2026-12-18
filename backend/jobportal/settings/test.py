from .base import *  # noqa: F401, F403

DEBUG = True

# SQLite in-memory exclusively for fast local unit/UAT automated tests (SRS Section 2.1)
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': ':memory:',
    }
}

PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.MD5PasswordHasher',
]

# Ensure tests don't make live Cloudinary network calls
CLOUDINARY_CLOUD_NAME = ''
CLOUDINARY_API_KEY = ''
CLOUDINARY_API_SECRET = ''
