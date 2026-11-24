import importlib
import os
from unittest import mock

from django.conf import settings
from django.test import SimpleTestCase

import config.settings
from config.settings import env_list


class EnvListTests(SimpleTestCase):
    def test_strips_spaces_and_drops_empty_values(self):
        with mock.patch.dict(os.environ, {'X_LIST': ' a.example , b.example,, '}):
            self.assertEqual(env_list('X_LIST'), ['a.example', 'b.example'])

    def test_missing_variable_is_empty_list(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(env_list('X_LIST'), [])


class HospitalInfoKeyTests(SimpleTestCase):
    """병원정보서비스 키는 비어 있으면 비급여 서비스 키를 쓴다."""

    def hospinfo_key(self, **env):
        # 설정 모듈을 다시 읽는다. .env는 이미 있는 환경 변수를 덮어쓰지 않으므로 여기서 넣은 값이 쓰인다.
        with mock.patch.dict(os.environ, env):
            module = importlib.reload(config.settings)
            key = module.HIRA_HOSPINFO_SERVICE_KEY
        importlib.reload(config.settings)
        return key

    def test_falls_back_to_main_key(self):
        self.assertEqual(self.hospinfo_key(HIRA_SERVICE_KEY='main', HIRA_HOSPINFO_SERVICE_KEY=''), 'main')

    def test_own_key_wins(self):
        self.assertEqual(self.hospinfo_key(HIRA_SERVICE_KEY='main', HIRA_HOSPINFO_SERVICE_KEY='info'), 'info')


class CacheSettingsTests(SimpleTestCase):
    def test_rate_limit_cache_holds_many_clients(self):
        self.assertGreaterEqual(settings.CACHES['default']['OPTIONS']['MAX_ENTRIES'], 10000)
