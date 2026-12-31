import os
import unittest
from uuid import uuid4
from fastapi.testclient import TestClient
import main


class InventoryTest(unittest.TestCase):
    def setUp(self):
        self.schema = 'test_' + uuid4().hex
        with main.db() as conn:
            conn.execute('CREATE SCHEMA ' + self.schema)
        original = main.db
        def scoped():
            conn = original()
            conn.execute('SET search_path TO ' + self.schema)
            conn.commit()
            return conn
        main.db = scoped
        self.addCleanup(self.cleanup_schema, original)
        self.client = self.enterContext(TestClient(main.app))

    def cleanup_schema(self, original):
        main.db = original
        with original() as conn:
            conn.execute('DROP SCHEMA ' + self.schema + ' CASCADE')

    def test_reports(self):
        for days in [7, 30, 90]:
            data = self.client.get('/api/report', params={'days': days}).json()
            self.assertEqual(len(data['series']),days)
            self.assertEqual(len(data['products']),24)
            self.assertEqual(sum(d['incoming']-d['outgoing'] for d in data['series']),
                             sum(m['delta'] for m in data['moves']))
        self.assertEqual(self.client.get('/api/report?days=3').status_code,422)

    def test_movements(self):
        body = dict(sku='EMB-101',units=7,kind='Salida',request_id=str(uuid4()))
        def submit(**opts):
            return self.client.post('/api/movements',json=body|opts)
        self.assertEqual(submit().status_code,409)
        self.assertEqual(submit(units=0).status_code,422)
        self.assertEqual(submit(sku='MISSING').status_code,404)
        for _ in range(2):
            self.assertEqual(submit(kind='Entrada').json()['stock'],7)
        self.assertEqual(submit().status_code,409)
        self.assertEqual(submit(request_id=str(uuid4())).json()['stock'],0)
        data = self.client.get('/api/report').json()
        self.assertEqual(data['products'][0]['state'],'Agotado')
        self.assertEqual(data['products'][0]['buy'],2*data['products'][0]['minimum'])
