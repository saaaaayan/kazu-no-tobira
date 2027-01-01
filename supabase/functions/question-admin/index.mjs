import { assertOwnProject } from '../../../server/environment.mjs';
import { maintenanceGate } from '../../../server/maintenance.mjs';
import pg from 'npm:pg@8.23.1';
import { createSupabaseOwnerAuth, requiresAdminMfa } from '../../../server/supabase-owner-auth.mjs';
import { createSupabaseQuestionReview } from '../../../server/supabase-question-review.mjs';
import { createQuestionChecks, siteOf } from '../../../server/question-checks.mjs';
import { createOwnerCheck } from '../../../server/owner-check.mjs';
import { createOwnerDevices, ownerPlayOn } from '../../../server/owner-play.mjs';
import { createAdminLearners } from '../../../server/admin-learners.mjs';
import { createLessonReviews } from '../../../server/lesson-reviews.mjs';
import { createAdminReports } from '../../../server/admin-reports.mjs';
import { createStageProductionService } from '../../../server/stage-production-service.mjs';
import { onlineQuestionReview } from '../../../server/online-question-review.mjs';
import { restrictedReviewPool } from '../../../server/restricted-review-pool.mjs';
assertOwnProject(Deno.env);

const connectionString = Deno.env.get('SUPABASE_DB_URL');
if (!connectionString) throw new Error('Missing hosted database configuration.');
const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
const pool = new pg.Pool({ connectionString, max: 2, connectionTimeoutMillis: 4000, idleTimeoutMillis: 10000 });
pool.on('error', () => console.error('Idle review database connection closed.'));
const restricted = restrictedReviewPool(pool);
const store = { ...createSupabaseQuestionReview(restricted), ...createStageProductionService(restricted), ...createQuestionChecks(restricted, siteOf(Deno.env.get('KAZU_WEB_ORIGIN'))), ...createOwnerCheck(restricted, { plays: ownerPlayOn(Deno.env) }), ...createOwnerDevices(restricted, ownerPlayOn(Deno.env)), ...createAdminLearners(restricted), ...createAdminReports(restricted), ...createLessonReviews(restricted) };
const projectUrl = Deno.env.get('SUPABASE_URL');
if (!projectUrl) throw new Error('Missing hosted Auth configuration.');
const auth = createSupabaseOwnerAuth(keys.default ?? Deno.env.get('SUPABASE_ANON_KEY'), store.isAdministratorSession, projectUrl, { requireMfa: requiresAdminMfa(Deno.env.get('KAZU_ADMIN_MFA')) });

const gate = request => maintenanceGate(request, { env: Deno.env, backend: projectUrl, key: keys.default ?? Deno.env.get('SUPABASE_ANON_KEY') });

Deno.serve(onlineQuestionReview({ store, auth, gate, webOrigin: Deno.env.get('KAZU_WEB_ORIGIN') }));
