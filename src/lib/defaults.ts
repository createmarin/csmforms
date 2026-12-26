import type { Timestamp } from 'firebase/firestore';
import {
  FALLBACK_EMAIL,
  type CustomFieldAnswers,
  type CustomFieldDefinition,
  type CustomFieldType,
  type FormKind,
  type StudioForm,
  type SubmissionStatus,
} from '../types/forms';

export const DEFAULT_FORMS: StudioForm[] = [
  {
    id: 'default-message',
    title: '応援メッセージ',
    kind: 'message',
    description:
      '作品や配信への感想、応援のひと言などをお気軽にお送りください。スタッフ・クリエイターみんなで大切に読ませていただきます。',
    deadlineText: '常時受付',
    bodyLabel: 'メッセージ内容',
    bodyPlaceholder: '作品の感想や応援メッセージをご記入ください（最大1,200文字）',
    askKeyword: false,
    keywordLabel: '',
    askAddress: false,
    requireEmail: false,
    isOpen: true,
    sortOrder: 10,
    createdBy: 'system',
    createdAt: null,
    updatedAt: null,
    isBuiltInDefault: true,
  },
  {
    id: 'default-inquiry',
    title: 'お問い合わせ',
    kind: 'inquiry',
    description:
      'お仕事・コラボレーションのご相談、取材依頼、グッズやサービスに関するご質問はこちらの窓口までお送りください。',
    deadlineText: '常時受付',
    bodyLabel: 'お問い合わせ内容',
    bodyPlaceholder: 'ご相談内容やご質問の詳細をご記入ください（最大1,200文字）',
    askKeyword: false,
    keywordLabel: '',
    askAddress: false,
    requireEmail: true,
    isOpen: true,
    sortOrder: 20,
    createdBy: 'system',
    createdAt: null,
    updatedAt: null,
    isBuiltInDefault: true,
  },
];

export const KIND_META: Record<
  FormKind,
  {
    label: string;
    shortLabel: string;
    textClass: string;
    surfaceClass: string;
    borderClass: string;
    accentHex: string;
    defaultBodyLabel: string;
    defaultPlaceholder: string;
  }
> = {
  message: {
    label: '応援メッセージ',
    shortLabel: 'メッセージ',
    textClass: 'text-[#0c6587]',
    surfaceClass: 'bg-[#ebf6fb]',
    borderClass: 'border-[#c5e4f0]',
    accentHex: '#0e7fa8',
    defaultBodyLabel: 'メッセージ内容',
    defaultPlaceholder: '作品の感想や応援メッセージをご記入ください',
  },
  inquiry: {
    label: 'お問い合わせ',
    shortLabel: 'お問い合わせ',
    textClass: 'text-[#285173]',
    surfaceClass: 'bg-[#eef4f9]',
    borderClass: 'border-[#cedde9]',
    accentHex: '#2f6590',
    defaultBodyLabel: 'お問い合わせ内容',
    defaultPlaceholder: 'ご相談内容やご質問の詳細をご記入ください',
  },
  present: {
    label: '企画・プレゼント応募',
    shortLabel: '企画応募',
    textClass: 'text-[#0f6b69]',
    surfaceClass: 'bg-[#eaf7f6]',
    borderClass: 'border-[#bfe3e0]',
    accentHex: '#0f7e7a',
    defaultBodyLabel: '応募メッセージ・コメント',
    defaultPlaceholder: '企画への参加コメントやご希望内容をご記入ください',
  },
};

export const STATUS_META: Record<
  SubmissionStatus,
  {
    label: string;
    textClass: string;
    surfaceClass: string;
    borderClass: string;
  }
> = {
  new: {
    label: '新着',
    textClass: 'text-[#0c6587]',
    surfaceClass: 'bg-[#e6f5fb]',
    borderClass: 'border-[#b8e0f0]',
  },
  read: {
    label: '確認済み',
    textClass: 'text-[#395063]',
    surfaceClass: 'bg-[#f1f5f8]',
    borderClass: 'border-[#d5dfe7]',
  },
  replied: {
    label: '返信済み',
    textClass: 'text-[#0f6b69]',
    surfaceClass: 'bg-[#e9f6f5]',
    borderClass: 'border-[#bce2de]',
  },
  archived: {
    label: 'アーカイブ',
    textClass: 'text-[#61717f]',
    surfaceClass: 'bg-[#f5f7f9]',
    borderClass: 'border-[#dfe5ea]',
  },
};

export const CUSTOM_FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  text: '短文回答（1行）',
  textarea: '長文回答（段落）',
  radio: 'ラジオボタン（単一選択）',
  checkbox: 'チェックボックス（複数選択）',
  select: 'プルダウン選択',
  scale: '均等目盛（評価スケール）',
  date: '日付',
  section: 'セクション見出し',
};

export const FORM_TEMPLATES: Record<
  string,
  { label: string; description: string; fields: CustomFieldDefinition[] }
> = {
  survey: {
    label: 'アンケート',
    description: '満足度・改善点・今後のリクエストを集計しやすい構成',
    fields: [
      {
        id: 'q_satisfaction',
        type: 'scale',
        label: '全体の満足度を教えてください',
        required: true,
        scaleMin: 1,
        scaleMax: 5,
        scaleMinLabel: '不満',
        scaleMaxLabel: 'とても満足',
      },
      {
        id: 'q_favorite',
        type: 'checkbox',
        label: '良かった点（複数選択可）',
        required: false,
        options: ['企画の内容', 'デザイン・ビジュアル', 'テンポ・進行', '参加しやすさ'],
      },
      {
        id: 'q_source',
        type: 'select',
        label: 'どこでこの企画を知りましたか？',
        required: false,
        options: ['X（旧Twitter）', 'YouTube / 配信', '公式サイト', '知人からの紹介', 'その他'],
      },
    ],
  },
  event: {
    label: 'イベント参加',
    description: '希望枠・参加方法・連絡事項の確認フォーム',
    fields: [
      {
        id: 'q_slot',
        type: 'radio',
        label: '参加希望の時間帯',
        required: true,
        options: ['昼の部（13:00〜）', '夜の部（19:00〜）', 'どちらでも参加可能'],
      },
      {
        id: 'q_date',
        type: 'date',
        label: '参加希望日',
        required: false,
      },
      {
        id: 'q_note',
        type: 'text',
        label: 'ご要望・配慮が必要な事項',
        placeholder: 'あれば短くご記入ください',
        required: false,
        maxLength: 100,
      },
    ],
  },
  present: {
    label: 'プレゼント応募',
    description: '希望賞品・参加経路を確認する応募フォーム',
    fields: [
      {
        id: 'q_prize',
        type: 'radio',
        label: 'ご希望の賞品',
        required: true,
        options: ['A賞：限定グッズセット', 'B賞：オリジナルステッカー', 'C賞：デジタル壁紙'],
      },
      {
        id: 'q_interest',
        type: 'checkbox',
        label: '今後見てみたい企画（複数選択可）',
        required: false,
        options: ['イラスト・制作メイキング', '配信コラボ', 'グッズ新作', 'ファン参加型企画'],
      },
    ],
  },
};

export function toMillis(value: Timestamp | Date | null | undefined): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return 0;
}

export function formatDateTime(value: Timestamp | Date | null | undefined): string {
  const ms = toMillis(value);
  if (!ms) return '—';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(value: Timestamp | Date | null | undefined): string {
  const ms = toMillis(value);
  if (!ms) return '—';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

export function formatShortDate(value: Timestamp | Date | null | undefined): string {
  const ms = toMillis(value);
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

export function buildReceiptCode(submissionId: string): string {
  const clean = submissionId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = clean.slice(0, 8).padEnd(8, '0');
  return `CSM-${suffix.slice(0, 4)}-${suffix.slice(4, 8)}`;
}

export function getShareUrl(formId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://form.csmarin.com';
  return `${origin}/?form=${encodeURIComponent(formId)}`;
}

export function sanitizeFormId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function isValidEmail(value: string): boolean {
  if (!value) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

export function buildMailtoHref(
  to: string,
  subject: string,
  body?: string,
): string {
  const recipient = isValidEmail(to) ? to : FALLBACK_EMAIL;
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const qs = params.toString();
  return `mailto:${recipient}${qs ? `?${qs}` : ''}`;
}

/** Neutralize spreadsheet formula injection when exporting user-supplied text to CSV */
export function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  const trimmed = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = trimmed.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function sanitizeCustomFields(raw: unknown): CustomFieldDefinition[] {
  if (!Array.isArray(raw)) return [];
  const allowedTypes = new Set<CustomFieldType>([
    'text',
    'textarea',
    'radio',
    'checkbox',
    'select',
    'scale',
    'date',
    'section',
  ]);
  const results: CustomFieldDefinition[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = typeof obj.type === 'string' && allowedTypes.has(obj.type as CustomFieldType)
      ? (obj.type as CustomFieldType)
      : 'text';
    const id = typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 48)
      : `q_${results.length + 1}`;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 120) : '';
    if (!label) continue;

    const field: CustomFieldDefinition = {
      id,
      type,
      label,
      required: Boolean(obj.required) && type !== 'section',
    };
    if (typeof obj.placeholder === 'string' && obj.placeholder.trim()) {
      field.placeholder = obj.placeholder.trim().slice(0, 120);
    }
    if (typeof obj.helpText === 'string' && obj.helpText.trim()) {
      field.helpText = obj.helpText.trim().slice(0, 200);
    }
    if (Array.isArray(obj.options)) {
      const opts = obj.options
        .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
        .map((o) => o.trim().slice(0, 80))
        .slice(0, 30);
      if (opts.length > 0) field.options = opts;
    }
    if (typeof obj.maxLength === 'number' && Number.isFinite(obj.maxLength) && obj.maxLength > 0) {
      field.maxLength = Math.min(1000, Math.round(obj.maxLength));
    }
    if (type === 'scale') {
      const min = typeof obj.scaleMin === 'number' ? Math.max(0, Math.min(1, Math.round(obj.scaleMin))) : 1;
      const max = typeof obj.scaleMax === 'number' ? Math.max(3, Math.min(10, Math.round(obj.scaleMax))) : 5;
      field.scaleMin = min;
      field.scaleMax = max;
      if (typeof obj.scaleMinLabel === 'string' && obj.scaleMinLabel.trim()) {
        field.scaleMinLabel = obj.scaleMinLabel.trim().slice(0, 40);
      }
      if (typeof obj.scaleMaxLabel === 'string' && obj.scaleMaxLabel.trim()) {
        field.scaleMaxLabel = obj.scaleMaxLabel.trim().slice(0, 40);
      }
    }
    results.push(field);
  }
  return results.slice(0, 30);
}

/**
 * Formats custom question answers into a clean, human-readable text block
 * that is persisted inside the existing Firestore `body` field (100% rules-compatible).
 */
export function composeSubmissionBody(
  customFields: CustomFieldDefinition[] | undefined,
  customAnswers: CustomFieldAnswers,
  freeBody: string,
  freeBodyLabel: string,
): string {
  const answerLines: string[] = [];
  if (customFields && customFields.length > 0) {
    for (const field of customFields) {
      if (field.type === 'section') continue;
      const val = customAnswers[field.id];
      const formatted = Array.isArray(val)
        ? val.filter(Boolean).join(', ')
        : typeof val === 'string'
          ? val.trim()
          : '';
      if (!formatted) continue;
      const cleanLabel = field.label.replace(/\s+/g, ' ').trim();
      if (field.type === 'scale') {
        const max = field.scaleMax ?? 5;
        answerLines.push(`Q. ${cleanLabel}：${formatted} / ${max}`);
      } else {
        answerLines.push(`Q. ${cleanLabel}：${formatted.replace(/\n+/g, ' / ')}`);
      }
    }
  }

  const trimmedBody = freeBody.trim();
  if (answerLines.length === 0) return trimmedBody;

  const sections: string[] = [`【回答内容】\n${answerLines.join('\n')}`];
  if (trimmedBody) {
    sections.push(`【${freeBodyLabel}】\n${trimmedBody}`);
  }
  return sections.join('\n\n');
}

/**
 * Parses `Q. 質問：回答` lines back out of a submission's `body` field
 * so the Admin Response Analytics tab can compute real charts from Firestore data.
 */
export function parseAnswersFromBody(body: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^Q\.\s*(.+?)：(.*)$/);
    if (match) {
      const key = match[1].trim();
      const val = match[2].trim();
      if (key && val) {
        parsed[key] = val;
      }
    }
  }
  return parsed;
}
