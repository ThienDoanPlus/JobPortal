#!/bin/sh
set -e

echo "Waiting for MySQL at ${DB_HOST:-db}:${DB_PORT:-3306}..."
python -c "
import os, socket, time
from urllib.parse import urlparse
db_url = os.environ.get('DATABASE_URL', '').strip()
if db_url and db_url.startswith(('mysql://', 'mysql2://', 'mariadb://')):
    parsed = urlparse(db_url)
    host = parsed.hostname or 'db'
    port = int(parsed.port or 3306)
else:
    host = os.environ.get('DB_HOST', 'db')
    port = int(os.environ.get('DB_PORT', '3306'))
for i in range(30):
    try:
        with socket.create_connection((host, port), timeout=3):
            print(f'MySQL TCP port ready at {host}:{port}!')
            break
    except OSError:
        time.sleep(2)
else:
    raise SystemExit(f'Timed out waiting for MySQL at {host}:{port}')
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

echo "Starting JobPortal Backend API on port ${PORT:-8000}..."
exec gunicorn jobportal.wsgi:application --bind "0.0.0.0:${PORT:-8000}" --workers "${GUNICORN_WORKERS:-2}" --timeout 60
