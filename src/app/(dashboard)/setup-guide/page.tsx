'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';

type InstitutionStepStatus = 'completed' | 'not_started' | 'locked';

type InstitutionBackendStep = {
  key: string;
  status: InstitutionStepStatus;
  is_locked: boolean;
  feature_key: string | null;
  required_plan: string | null;
};

type InstitutionDashboardData = {
  account_type: 'institution';
  current_plan: string;
  steps: InstitutionBackendStep[];
  completed_steps: number;
  total_steps: number;
  percent: number;
  guide_started_at: string | null;
  last_step_viewed: string | null;
  dismissed: boolean;
  dismissed_at: string | null;
};

type SoloSteps = {
  profile: boolean;
  classes: boolean;
  subjects: boolean;
  students: boolean;
  results_entered: boolean;
  reports_generated: boolean;
};

type SoloDashboardData = {
  account_type: 'solo_teacher';
  current_plan: string;
  steps: SoloSteps;
  completed_steps: number;
  total_steps: number;
  percent: number;
  guide_started_at: string | null;
  last_step_viewed: string | null;
  dismissed: boolean;
  dismissed_at: string | null;
};

type DashboardData = InstitutionDashboardData | SoloDashboardData;

const STEP_ORDER = [
  'profile', 'academic_term', 'classes', 'subjects', 'students', 'grading',
  'staff', 'results_entered', 'results_locked_or_published', 'parent_access',
  'attendance', 'homework', 'fees',
];

const FAST_PATH_INSTITUTION_KEYS = [
  'profile', 'academic_term', 'classes', 'subjects', 'students', 'grading', 'results_entered',
];

const STEP_KEY_TO_I18N: Record<string, string> = {
  profile: 'profile',
  academic_term: 'academicTerm',
  classes: 'classes',
  subjects: 'subjects',
  students: 'students',
  grading: 'grading',
  staff: 'staff',
  results_entered: 'resultsEntered',
  results_locked_or_published: 'resultsLocked',
  parent_access: 'parentAccess',
  attendance: 'attendance',
  homework: 'homework',
  fees: 'fees',
};

const STEP_ACTIONS: Record<string, { routes: { route: string; labelKey: string }[] }> = {
  profile: { routes: [{ route: '/settings/institution', labelKey: 'action' }] },
  academic_term: { routes: [{ route: '/settings/academic', labelKey: 'action' }] },
  classes: { routes: [{ route: '/classes/new', labelKey: 'action' }] },
  subjects: { routes: [{ route: '/settings/subjects/new', labelKey: 'action' }] },
  students: { routes: [{ route: '/students', labelKey: 'action' }] },
  grading: { routes: [{ route: '/admin', labelKey: 'action' }] },
  staff: {
    routes: [
      { route: '/settings/teachers/new', labelKey: 'actionAdd' },
      { route: '/roles', labelKey: 'actionRoles' },
    ],
  },
  results_entered: { routes: [{ route: '/scores', labelKey: 'action' }] },
  results_locked_or_published: { routes: [{ route: '/reports/lock', labelKey: 'action' }] },
  parent_access: { routes: [{ route: '/parents', labelKey: 'action' }] },
  attendance: { routes: [{ route: '/attendance', labelKey: 'action' }] },
  homework: { routes: [{ route: '/homework', labelKey: 'action' }] },
  fees: { routes: [{ route: '/fees/structures', labelKey: 'action' }] },
};

const SOLO_STEP_CONFIG: { key: keyof SoloSteps; i18nKey: string; route: string }[] = [
  { key: 'profile', i18nKey: 'profile', route: '/settings/profile' },
  { key: 'classes', i18nKey: 'classes', route: '/classes/new' },
  { key: 'subjects', i18nKey: 'subjects', route: '/settings/subjects/new' },
  { key: 'students', i18nKey: 'students', route: '/students' },
  { key: 'results_entered', i18nKey: 'resultsEntered', route: '/scores' },
  { key: 'reports_generated', i18nKey: 'reportsGenerated', route: '/reports/generate' },
];

export default function SetupGuidePage() {
  const t = useTranslations('setupGuidePage');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeStatus, setTypeStatus] = useState<{ status: string; type: string } | null>(null);

  const supabase = createClient();

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase.rpc('get_onboarding_dashboard');
      if (error) setError(error.message);
      else setData(data as DashboardData);
      setLoading(false);
    }
    load();
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: p } = await supabase.from('users').select('organization_id').eq('id', user.id).single();
      if (!p?.organization_id) return;
      const { data: o } = await supabase.from('organizations').select('type, type_verification_status').eq('id', p.organization_id).single();
      if (o) setTypeStatus({ status: o.type_verification_status, type: o.type });
    })();
  }, []);

  async function handleStepClick(stepKey: string) {
    supabase.rpc('mark_onboarding_step_viewed', { p_step_key: stepKey });
  }

  async function handleDismiss() {
    const { data: updated } = await supabase.rpc('dismiss_onboarding_guide');
    if (data) {
      setData({ ...data, dismissed: true, dismissed_at: updated?.dismissed_at ?? new Date().toISOString() });
    }
  }

  if (loading) return <div className="p-8 text-gray-500">{t('loading')}</div>;
  if (error || !data) {
    return (
      <div className="p-8 text-red-600">
        {t('loadFailed')} {error ?? ''}
      </div>
    );
  }

  const allComplete = data.completed_steps === data.total_steps;

  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">{t('title')}</h1>
        <p className="text-gray-600 mt-1">
          {data.account_type === 'solo_teacher' ? t('subtitleSolo') : t('subtitleSchool')}
        </p>
      </div>

      <div className="mb-4 text-xs text-gray-500">
        {t('currentPlan')} <span className="font-medium text-gray-700">{data.current_plan}</span>
      </div>

      {typeStatus && typeStatus.status !== 'verified' && (
        <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <p className="font-medium">{t('typeVerificationBanner')}</p>
          <p className="mt-0.5">{t('typeVerificationBody', { type: typeStatus.type })}</p>
        </div>
      )}

      <div className="mb-8">
        <div className="flex justify-between items-baseline mb-2">
          <span className="text-sm font-medium text-gray-700">
            {data.account_type === 'solo_teacher' ? t('classroomSetup') : t('schoolSetup')} — {t('percentComplete', { percent: data.percent })}
          </span>
          <span className="text-sm text-gray-500">
            {t('stepsDone', { completed: data.completed_steps, total: data.total_steps })}
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2.5">
          <div
            className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
            style={{ width: `${data.percent}%` }}
          />
        </div>
        <p className="text-xs text-gray-400 mt-2">{t('estimatedTime')}</p>
      </div>

      {allComplete && (
        <div className="mb-8 p-4 bg-green-50 border border-green-200 rounded-lg">
          <p className="font-medium text-green-800">
            {data.account_type === 'solo_teacher' ? t('classroomReady') : t('schoolReady')}
          </p>
          <p className="text-sm text-green-700 mt-1">{t('congrats')}</p>
        </div>
      )}

      {data.account_type === 'institution' && (
        <FastPathInstitution data={data} onStepClick={handleStepClick} />
      )}

      {data.account_type === 'institution' ? (
        <InstitutionChecklist data={data} onStepClick={handleStepClick} />
      ) : (
        <SoloChecklist data={data} onStepClick={handleStepClick} />
      )}

      {!data.dismissed && (
        <button onClick={handleDismiss} className="mt-6 text-sm text-gray-400 hover:text-gray-600">
          {t('hideGuide')}
        </button>
      )}
    </div>
  );
}

function FastPathInstitution({
  data,
  onStepClick,
}: {
  data: InstitutionDashboardData;
  onStepClick: (key: string) => void;
}) {
  const t = useTranslations('setupGuidePage');
  const stepsByKey = Object.fromEntries(data.steps.map((s) => [s.key, s]));
  const fastSteps = FAST_PATH_INSTITUTION_KEYS
    .map((key) => ({ backend: stepsByKey[key], i18nKey: STEP_KEY_TO_I18N[key] }))
    .filter((s) => s.backend && s.i18nKey);

  const trackedDone = fastSteps.filter((s) => s.backend.status === 'completed').length;

  return (
    <div className="mb-8 rounded-lg border border-indigo-200 bg-indigo-50 p-5">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-bold text-indigo-900">{t('first10Minutes')}</span>
        <span className="text-xs text-indigo-600">{t('first10MinutesDone', { done: trackedDone, total: fastSteps.length })}</span>
      </div>
      <p className="text-xs text-indigo-700 mb-4">{t('first10MinutesSub')}</p>

      <div className="space-y-2">
        {fastSteps.map(({ backend, i18nKey }) => {
          const isDone = backend.status === 'completed';
          const isLocked = backend.status === 'locked';
          const actions = STEP_ACTIONS[backend.key]?.routes ?? [];
          const firstRoute = actions[0]?.route;

          return (
            <div key={backend.key} className="flex items-center justify-between bg-white rounded-md px-3 py-2 border border-indigo-100">
              <div className="flex items-center gap-2">
                <span className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${
                  isDone ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 text-transparent'
                }`}>✓</span>
                <span className="text-sm text-gray-800">{t(`steps.${i18nKey}.title`)}</span>
              </div>
              {isLocked ? (
                <Link href="/settings#billing" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                  {t('viewPlans')}
                </Link>
              ) : (
                !isDone && firstRoute && (
                  <Link
                    href={firstRoute}
                    onClick={() => onStepClick(backend.key)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    {t('setUpNow')}
                  </Link>
                )
              )}
            </div>
          );
        })}

        <div className="flex items-center justify-between bg-white rounded-md px-3 py-2 border border-indigo-100">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-full border border-gray-300" />
            <span className="text-sm text-gray-800">{t('generatePreviewReport')}</span>
          </div>
          <Link href="/reports/generate" className="text-xs font-medium text-blue-600 hover:text-blue-700">
            {t('tryIt')}
          </Link>
        </div>
      </div>
    </div>
  );
}

function InstitutionChecklist({
  data,
  onStepClick,
}: {
  data: InstitutionDashboardData;
  onStepClick: (key: string) => void;
}) {
  const t = useTranslations('setupGuidePage');
  const stepsByKey = Object.fromEntries(data.steps.map((s) => [s.key, s]));
  const orderedSteps = STEP_ORDER
    .map((key) => ({ backend: stepsByKey[key], i18nKey: STEP_KEY_TO_I18N[key] }))
    .filter((s) => s.backend && s.i18nKey);

  return (
    <div className="space-y-3">
      {orderedSteps.map(({ backend, i18nKey }) => {
        const isDone = backend.status === 'completed';
        const isLocked = backend.status === 'locked';
        const actions = STEP_ACTIONS[backend.key]?.routes ?? [];

        return (
          <div
            key={backend.key}
            className={`flex items-center justify-between p-4 border rounded-lg ${
              isLocked ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-200'
            }`}
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full border flex items-center justify-center text-xs ${
                  isDone
                    ? 'bg-green-500 border-green-500 text-white'
                    : isLocked
                    ? 'bg-gray-200 border-gray-300 text-gray-400'
                    : 'border-gray-300 text-transparent'
                }`}
              >
                {isLocked ? '🔒' : '✓'}
              </span>
              <div>
                <p className={`font-medium ${isLocked ? 'text-gray-400' : 'text-gray-900'}`}>
                  {t(`steps.${i18nKey}.title`)}
                </p>
                <p className={`text-sm ${isLocked ? 'text-gray-400' : 'text-gray-500'}`}>
                  {isLocked && backend.required_plan
                    ? t('availableOn', { plan: backend.required_plan })
                    : t(`steps.${i18nKey}.description`)}
                </p>
              </div>
            </div>

            <div className="flex-shrink-0 flex gap-3 ml-4">
              {isLocked ? (
                <Link href="/settings#billing" className="text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap">
                  {t('viewPlans')}
                </Link>
              ) : (
                !isDone &&
                actions.map((action) => (
                  <Link
                    key={action.route}
                    href={action.route}
                    onClick={() => onStepClick(backend.key)}
                    className="text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                  >
                    {t(`steps.${i18nKey}.${action.labelKey}`)} →
                  </Link>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SoloChecklist({
  data,
  onStepClick,
}: {
  data: SoloDashboardData;
  onStepClick: (key: string) => void;
}) {
  const t = useTranslations('setupGuidePage');

  return (
    <>
      <div className="mb-4">
        <span className="text-sm font-bold text-indigo-900">{t('first10Minutes')}</span>
        <p className="text-xs text-indigo-700">{t('first10MinutesSub')}</p>
      </div>
      <div className="space-y-3">
        {SOLO_STEP_CONFIG.map((step) => {
          const isDone = data.steps[step.key];

          return (
            <div key={step.key} className="flex items-center justify-between p-4 border rounded-lg bg-white border-gray-200">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full border flex items-center justify-center text-xs ${
                    isDone ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 text-transparent'
                  }`}
                >
                  ✓
                </span>
                <div>
                  <p className="font-medium text-gray-900">{t(`soloSteps.${step.i18nKey}.title`)}</p>
                  <p className="text-sm text-gray-500">{t(`soloSteps.${step.i18nKey}.description`)}</p>
                </div>
              </div>

              {!isDone && (
                <Link
                  href={step.route}
                  onClick={() => onStepClick(step.key)}
                  className="flex-shrink-0 text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap ml-4"
                >
                  {t(`soloSteps.${step.i18nKey}.action`)} →
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}