import os
from urllib.parse import unquote, urlparse
from .base import *  # noqa: F401, F403

# Support PyMySQL fallback if mysqlclient C bindings aren't present on host
try:
    import MySQLdb  # noqa: F401
except ImportError:
    import pymysql

    pymysql.install_as_MySQLdb()


def _build_mysql_config() -> dict:
    db_url = os.environ.get('DATABASE_URL', '').strip()
    if db_url and db_url.startswith(('mysql://', 'mysql2://', 'mariadb://')):
        parsed = urlparse(db_url)
        name = parsed.path.lstrip('/')
        user = unquote(parsed.username or '')
        password = unquote(parsed.password or '')
        host = parsed.hostname or 'db'
        port = str(parsed.port or 3306)
    else:
        name = os.environ.get('DB_NAME', 'jobportal')
        user = os.environ.get('DB_USER', 'root')
        password = os.environ.get('DB_PASSWORD', '')
        host = os.environ.get('DB_HOST', 'db')
        port = os.environ.get('DB_PORT', '3306')

    options = {
        'charset': 'utf8mb4',
        'init_command': "SET sql_mode='STRICT_TRANS_TABLES'",
    }

    # Optional TLS/SSL for managed cloud MySQL providers (e.g., Enzonic, Aiven, Railway)
    if os.environ.get('DB_SSL_REQUIRED', 'False').lower() in ('1', 'true', 'yes'):
        ssl_ca = os.environ.get('DB_SSL_CA', '').strip()
        options['ssl'] = {'ca': ssl_ca} if ssl_ca else {}

    return {
        'ENGINE': 'django.db.backends.mysql',
        'NAME': name,
        'USER': user,
        'PASSWORD': password,
        'HOST': host,
        'PORT': port,
        'CONN_MAX_AGE': int(os.environ.get('DB_CONN_MAX_AGE', '60')),
        'CONN_HEALTH_CHECKS': True,
        'OPTIONS': options,
    }


DATABASES = {
    'default': _build_mysql_config()
}
