import os
from django.core.management.base import BaseCommand
from oauth2_provider.models import Application


class Command(BaseCommand):
    help = 'Create or update the OAuth2 Application for JobPortal Mobile App'

    def handle(self, *args, **options):
        client_id = os.environ.get('OAUTH2_CLIENT_ID', 'jobportal-mobile-client')
        client_secret = os.environ.get('OAUTH2_CLIENT_SECRET', 'jobportal-dev-client-secret')

        app, created = Application.objects.get_or_create(
            client_id=client_id,
            defaults={
                'name': 'JobPortal Mobile App',
                'client_type': Application.CLIENT_CONFIDENTIAL,
                'authorization_grant_type': Application.GRANT_PASSWORD,
                'client_secret': client_secret,
                'skip_authorization': True,
            },
        )
        if not created:
            app.name = 'JobPortal Mobile App'
            app.client_type = Application.CLIENT_CONFIDENTIAL
            app.authorization_grant_type = Application.GRANT_PASSWORD
            app.client_secret = client_secret
            app.skip_authorization = True
            app.save()
            self.stdout.write(self.style.SUCCESS(f'Updated OAuth2 Application: {client_id}'))
        else:
            self.stdout.write(self.style.SUCCESS(f'Created OAuth2 Application: {client_id}'))
