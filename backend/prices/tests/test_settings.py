import os
from unittest import mock

from django.conf import settings
from django.test import SimpleTestCase

from config.settings import env_list


class EnvListTests(SimpleTestCase):
    def test_strips_spaces_and_drops_empty_values(self):
        with mock.patch.dict(os.environ, {'X_LIST': ' a.example , b.example,, '}):
            self.assertEqual(env_list('X_LIST'), ['a.example', 'b.example'])

    def test_missing_variable_is_empty_list(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(env_list('X_LIST'), [])


class CacheSettingsTests(SimpleTestCase):
    def test_rate_limit_cache_holds_many_clients(self):
        self.assertGreaterEqual(settings.CACHES['default']['OPTIONS']['MAX_ENTRIES'], 10000)
