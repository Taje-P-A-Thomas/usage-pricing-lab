// Download everything this account saved: ?format=json, or ?format=csv&table=<key>.
import { exportRoute } from '@pillar/core/account';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const GET = exportRoute(db);
