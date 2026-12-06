import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://drinkware:drinkware_dev@localhost:5432/drinkware_test?schema=public';
process.env.PAYSTACK_SECRET_KEY = 'sk_test_fake_secret_for_tests';
process.env.APP_URL = 'http://localhost:5173';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'drinkware-test-uploads');
process.env.UPLOAD_PUBLIC_URL = 'http://localhost:4000/uploads';
process.env.SMTP_HOST = '';
