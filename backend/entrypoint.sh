#!/bin/sh
set -e

echo "Waiting for MySQL at ${DB_HOST:-db}:${DB_PORT:-3306}..."
python -c "
import os, socket, time
host = os.environ.get('DB_HOST', 'db')
port = int(os.environ.get('DB_PORT', '3306'))
for i in range(30):
    try:
        with socket.create_connection((host, port), timeout=2):
            print('MySQL TCP port is ready!')
            break
    except OSError:
        time.sleep(2)
else:
    raise SystemExit('Timed out waiting for MySQL')
"

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Configuring OAuth2 application..."
python manage.py setup_oauth_app

echo "Collecting static files..."
python manage.py collectstatic --noinput

if [ -n "$DJANGO_SUPERUSER_PASSWORD" ]; then
  echo "Ensuring initial Admin superuser..."
  python manage.py shell -c "
import os
from django.contrib.auth import get_user_model
from django.db.models import Q
User = get_user_model()
username = os.environ.get('DJANGO_SUPERUSER_USERNAME', 'admin')
email = os.environ.get('DJANGO_SUPERUSER_EMAIL', 'admin@jobportal.vn')
password = os.environ.get('DJANGO_SUPERUSER_PASSWORD')
if not User.objects.filter(Q(username=username) | Q(email__iexact=email)).exists():
    User.objects.create_superuser(username=username, email=email, password=password, full_name='System Administrator')
else:
    print('Initial Admin superuser already exists, skipping.')
"
fi

echo "Starting JobPortal Backend API..."
exec gunicorn jobportal.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 60
