import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { DEFAULT_FORMS, sanitizeCustomFields, toMillis } from './defaults';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FORM_LIMITS,
  SUBMISSION_LIMITS,
  type CsmProfile,
  type CustomFieldDefinition,
  type FormKind,
  type StudioForm,
  type StudioFormInput,
  type StudioSubmission,
  type StudioSubmissionInput,
  type SubmissionStatus,
} from '../types/forms';

const FORMS_COLLECTION = 'studioForms';
const SUBMISSIONS_COLLECTION = 'studioSubmissions';
const PROFILES_COLLECTION = 'csmProfiles';
const LOCAL_SCHEMA_KEY = 'csm_forms_custom_fields_v1';

function readLocalCustomFieldsMap(): Record<string, CustomFieldDefinition[]> {
  try {
    const raw = localStorage.getItem(LOCAL_SCHEMA_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, CustomFieldDefinition[]> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const fields = sanitizeCustomFields(val);
      if (fields.length > 0) out[key] = fields;
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalCustomFields(formId: string, fields: CustomFieldDefinition[]): void {
  try {
    const current = readLocalCustomFieldsMap();
    if (fields.length > 0) {
      current[formId] = fields;
    } else {
      delete current[formId];
    }
    localStorage.setItem(LOCAL_SCHEMA_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeKind(raw: unknown): FormKind {
  if (raw === 'inquiry' || raw === 'present' || raw === 'message') return raw;
  return 'message';
}

function normalizeStatus(raw: unknown): SubmissionStatus {
  if (raw === 'read' || raw === 'replied' || raw === 'archived' || raw === 'new') return raw;
  return 'new';
}

function mapFormDoc(
  id: string,
  data: DocumentData,
  localSchemas: Record<string, CustomFieldDefinition[]>,
): StudioForm {
  const remoteFields = sanitizeCustomFields(data.customFields);
  const customFields = remoteFields.length > 0 ? remoteFields : (localSchemas[id] ?? []);
  return {
    id,
    title: typeof data.title === 'string' ? data.title : id,
    kind: normalizeKind(data.kind),
    description: typeof data.description === 'string' ? data.description : '',
    deadlineText: typeof data.deadlineText === 'string' ? data.deadlineText : '',
    bodyLabel: typeof data.bodyLabel === 'string' ? data.bodyLabel : '内容',
    bodyPlaceholder: typeof data.bodyPlaceholder === 'string' ? data.bodyPlaceholder : '',
    askKeyword: Boolean(data.askKeyword),
    keywordLabel: typeof data.keywordLabel === 'string' ? data.keywordLabel : '',
    askAddress: Boolean(data.askAddress),
    requireEmail: Boolean(data.requireEmail),
    isOpen: Boolean(data.isOpen),
    sortOrder: typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder) ? data.sortOrder : 100,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
    isBuiltInDefault: false,
    customFields,
  };
}

function mapSubmissionDoc(id: string, data: DocumentData): StudioSubmission {
  return {
    id,
    uid: typeof data.uid === 'string' ? data.uid : '',
    csmIdCode: typeof data.csmIdCode === 'string' ? data.csmIdCode : '',
    formId: typeof data.formId === 'string' ? data.formId : '',
    kind: normalizeKind(data.kind),
    status: normalizeStatus(data.status),
    name: typeof data.name === 'string' ? data.name : '',
    email: typeof data.email === 'string' ? data.email : '',
    subject: typeof data.subject === 'string' ? data.subject : '',
    body: typeof data.body === 'string' ? data.body : '',
    keyword: typeof data.keyword === 'string' ? data.keyword : '',
    address: typeof data.address === 'string' ? data.address : '',
    agreedToPolicy: true,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

function sortForms(forms: StudioForm[]): StudioForm[] {
  return [...forms].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return toMillis(b.updatedAt) - toMillis(a.updatedAt);
  });
}

function mergeWithDefaults(
  dbForms: StudioForm[],
  includeClosedDefaults: boolean,
  localSchemas: Record<string, CustomFieldDefinition[]>,
): StudioForm[] {
  const byId = new Map<string, StudioForm>();
  for (const def of DEFAULT_FORMS) {
    byId.set(def.id, {
      ...def,
      customFields: localSchemas[def.id] ?? def.customFields ?? [],
    });
  }
  for (const form of dbForms) {
    byId.set(form.id, form);
  }
  const merged = Array.from(byId.values());
  const filtered = includeClosedDefaults ? merged : merged.filter((f) => f.isOpen);
  return sortForms(filtered);
}

/**
 * Fetch publicly open forms (where('isOpen', '==', true), limit(30))
 * and merge with built-in defaults so default-message and default-inquiry always appear.
 */
export async function fetchPublicForms(): Promise<{ forms: StudioForm[]; fromCacheFallback: boolean }> {
  const localSchemas = readLocalCustomFieldsMap();
  try {
    const q = query(
      collection(db, FORMS_COLLECTION),
      where('isOpen', '==', true),
      limit(30),
    );
    const snap = await getDocs(q);
    const dbForms = snap.docs.map((d) => mapFormDoc(d.id, d.data(), localSchemas));
    return { forms: mergeWithDefaults(dbForms, false, localSchemas), fromCacheFallback: false };
  } catch (error) {
    console.warn('Could not load studioForms from Firestore; showing built-in defaults.', error);
    return {
      forms: sortForms(
        DEFAULT_FORMS.map((def) => ({
          ...def,
          customFields: localSchemas[def.id] ?? [],
        })),
      ),
      fromCacheFallback: true,
    };
  }
}

/** Admin query: load all studioForms (up to 100) including closed forms */
export async function fetchAllFormsAdmin(): Promise<StudioForm[]> {
  const localSchemas = readLocalCustomFieldsMap();
  try {
    const q = query(collection(db, FORMS_COLLECTION), limit(100));
    const snap = await getDocs(q);
    const dbForms = snap.docs.map((d) => mapFormDoc(d.id, d.data(), localSchemas));
    return sortForms(dbForms);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, FORMS_COLLECTION);
  }
}

export interface SaveStudioFormResult {
  customFieldsSyncedToCloud: boolean;
}

/**
 * Save or create a studioForm document with strict CSM-Hub field compatibility.
 * If customFields are configured, persists them locally and attempts a cloud sync
 * in a separate updateDoc so strict Firestore rules never block saving the base form.
 */
export async function saveStudioForm(
  formId: string,
  input: StudioFormInput,
  createdByUid: string,
  isNew: boolean,
  customFields: CustomFieldDefinition[] = [],
): Promise<SaveStudioFormResult> {
  const safeSortOrder = Math.min(
    FORM_LIMITS.sortOrderMax,
    Math.max(FORM_LIMITS.sortOrderMin, Math.round(Number(input.sortOrder) || 0)),
  );

  const payload = {
    title: input.title.trim().slice(0, FORM_LIMITS.titleMax),
    kind: normalizeKind(input.kind),
    description: input.description.trim().slice(0, FORM_LIMITS.descriptionMax),
    deadlineText: input.deadlineText.trim().slice(0, FORM_LIMITS.deadlineTextMax),
    bodyLabel: (input.bodyLabel.trim() || '内容').slice(0, FORM_LIMITS.bodyLabelMax),
    bodyPlaceholder: input.bodyPlaceholder.trim().slice(0, FORM_LIMITS.bodyPlaceholderMax),
    askKeyword: Boolean(input.askKeyword),
    keywordLabel: input.askKeyword
      ? input.keywordLabel.trim().slice(0, FORM_LIMITS.keywordLabelMax)
      : '',
    askAddress: Boolean(input.askAddress),
    requireEmail: Boolean(input.requireEmail),
    isOpen: Boolean(input.isOpen),
    sortOrder: safeSortOrder,
    createdBy: createdByUid,
    updatedAt: serverTimestamp(),
  };

  const docPath = `${FORMS_COLLECTION}/${formId}`;
  try {
    if (isNew) {
      await setDoc(doc(db, FORMS_COLLECTION, formId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, FORMS_COLLECTION, formId), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, docPath);
  }

  // Persist sanitized customFields locally and opportunistically sync to Firestore
  const sanitized = sanitizeCustomFields(customFields);
  writeLocalCustomFields(formId, sanitized);

  if (sanitized.length === 0) {
    return { customFieldsSyncedToCloud: true };
  }

  try {
    await updateDoc(doc(db, FORMS_COLLECTION, formId), {
      customFields: sanitized,
    });
    return { customFieldsSyncedToCloud: true };
  } catch {
    // Expected when CSM-Hub firestore.rules restricts studioForms keys with hasOnly(...)
    return { customFieldsSyncedToCloud: false };
  }
}

export async function toggleStudioFormOpen(formId: string, isOpen: boolean): Promise<void> {
  const docPath = `${FORMS_COLLECTION}/${formId}`;
  try {
    await updateDoc(doc(db, FORMS_COLLECTION, formId), {
      isOpen: Boolean(isOpen),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteStudioForm(formId: string): Promise<void> {
  const docPath = `${FORMS_COLLECTION}/${formId}`;
  try {
    await deleteDoc(doc(db, FORMS_COLLECTION, formId));
    writeLocalCustomFields(formId, []);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

/** Read user's CSM-Hub profile for autofill (graceful fallback if absent) */
export async function fetchCsmProfile(uid: string): Promise<CsmProfile | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, PROFILES_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid,
      displayName: typeof data.displayName === 'string' ? data.displayName : '',
      csmIdCode: typeof data.csmIdCode === 'string' ? data.csmIdCode : '',
    };
  } catch (error) {
    console.warn('Could not read csmProfiles document (using Google profile fallback):', error);
    return null;
  }
}

/** Create a submission document in /studioSubmissions (requires email-verified user) */
export async function createStudioSubmission(
  input: StudioSubmissionInput,
  uid: string,
  csmIdCode: string,
): Promise<{ id: string }> {
  const payload = {
    uid,
    csmIdCode: (csmIdCode || '').slice(0, 32),
    formId: input.formId.trim().slice(0, FORM_LIMITS.formIdMax),
    kind: normalizeKind(input.kind),
    status: 'new' as const,
    name: input.name.trim().slice(0, SUBMISSION_LIMITS.nameMax),
    email: input.email.trim().slice(0, SUBMISSION_LIMITS.emailMax),
    subject: input.subject.trim().slice(0, SUBMISSION_LIMITS.subjectMax),
    body: input.body.trim().slice(0, SUBMISSION_LIMITS.bodyMax),
    keyword: input.keyword.trim().slice(0, SUBMISSION_LIMITS.keywordMax),
    address: input.address.trim().slice(0, SUBMISSION_LIMITS.addressMax),
    agreedToPolicy: true as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, SUBMISSIONS_COLLECTION), payload);
    return { id: ref.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SUBMISSIONS_COLLECTION);
  }
}

/** Fetch current user's own submissions (where('uid', '==', uid)) */
export async function fetchMySubmissions(uid: string): Promise<StudioSubmission[]> {
  if (!uid) return [];
  try {
    const q = query(
      collection(db, SUBMISSIONS_COLLECTION),
      where('uid', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSubmissionDoc(d.id, d.data()))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SUBMISSIONS_COLLECTION);
  }
}

/** Admin query: fetch recent submissions across all users */
export async function fetchAllSubmissionsAdmin(): Promise<StudioSubmission[]> {
  try {
    const q = query(collection(db, SUBMISSIONS_COLLECTION), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSubmissionDoc(d.id, d.data()))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SUBMISSIONS_COLLECTION);
  }
}

export async function updateSubmissionStatus(
  submissionId: string,
  status: SubmissionStatus,
): Promise<void> {
  const docPath = `${SUBMISSIONS_COLLECTION}/${submissionId}`;
  try {
    await updateDoc(doc(db, SUBMISSIONS_COLLECTION, submissionId), {
      status: normalizeStatus(status),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteSubmission(submissionId: string): Promise<void> {
  const docPath = `${SUBMISSIONS_COLLECTION}/${submissionId}`;
  try {
    await deleteDoc(doc(db, SUBMISSIONS_COLLECTION, submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
