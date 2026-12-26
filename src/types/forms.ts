import type { Timestamp } from 'firebase/firestore';

export type FormKind = 'message' | 'inquiry' | 'present';

export type SubmissionStatus = 'new' | 'read' | 'replied' | 'archived';

// Extensible Google Forms-style custom field types
export type CustomFieldType =
  | 'text'
  | 'textarea'
  | 'radio'
  | 'checkbox'
  | 'select'
  | 'scale'
  | 'date'
  | 'section';

export interface CustomFieldDefinition {
  id: string;
  type: CustomFieldType;
  label: string;
  placeholder?: string;
  helpText?: string;
  required?: boolean;
  options?: string[];
  maxLength?: number;
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
}

export type CustomFieldValue = string | string[];
export type CustomFieldAnswers = Record<string, CustomFieldValue>;

export interface StudioForm {
  id: string;
  title: string;
  kind: FormKind;
  description: string;
  deadlineText: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  askKeyword: boolean;
  keywordLabel: string;
  askAddress: boolean;
  requireEmail: boolean;
  isOpen: boolean;
  sortOrder: number;
  createdBy: string;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
  /** True when rendered from built-in defaults (not yet stored in Firestore) */
  isBuiltInDefault?: boolean;
  /** Optional future custom field definitions (only rendered when configured) */
  customFields?: CustomFieldDefinition[];
}

export interface StudioFormInput {
  id?: string;
  title: string;
  kind: FormKind;
  description: string;
  deadlineText: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  askKeyword: boolean;
  keywordLabel: string;
  askAddress: boolean;
  requireEmail: boolean;
  isOpen: boolean;
  sortOrder: number;
}

export interface StudioSubmission {
  id: string;
  uid: string;
  csmIdCode: string;
  formId: string;
  kind: FormKind;
  status: SubmissionStatus;
  name: string;
  email: string;
  subject: string;
  body: string;
  keyword: string;
  address: string;
  agreedToPolicy: true;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface StudioSubmissionInput {
  formId: string;
  kind: FormKind;
  name: string;
  email: string;
  subject: string;
  body: string;
  keyword: string;
  address: string;
  agreedToPolicy: true;
}

export interface CsmProfile {
  uid: string;
  displayName: string;
  csmIdCode: string;
}

export const ADMIN_EMAIL = 'tailangwuyan31@gmail.com';
export const FALLBACK_EMAIL = 'info@csmarin.com';
export const TERMS_URL = 'https://www.csmarin.com/terms/';
export const PRIVACY_URL = 'https://www.csmarin.com/privacy-policy/';
export const PUBLIC_BASE_URL = 'https://form.csmarin.com';
export const COOLDOWN_SECONDS = 15;

export const FORM_LIMITS = {
  formIdMax: 64,
  titleMin: 1,
  titleMax: 80,
  descriptionMax: 400,
  deadlineTextMax: 60,
  bodyLabelMin: 1,
  bodyLabelMax: 60,
  bodyPlaceholderMax: 120,
  keywordLabelMax: 60,
  sortOrderMin: 0,
  sortOrderMax: 999,
} as const;

export const SUBMISSION_LIMITS = {
  nameMin: 1,
  nameMax: 60,
  emailMax: 254,
  subjectMax: 100,
  bodyMin: 1,
  bodyMax: 1200,
  keywordMax: 100,
  addressMax: 200,
} as const;
