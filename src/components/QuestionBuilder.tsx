import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CUSTOM_FIELD_TYPE_LABELS,
  FORM_TEMPLATES,
} from '../lib/defaults';
import type {
  CustomFieldAnswers,
  CustomFieldDefinition,
  CustomFieldType,
} from '../types/forms';
import { DynamicFieldRenderer } from './DynamicFieldRenderer';

interface QuestionBuilderProps {
  fields: CustomFieldDefinition[];
  onChange: (fields: CustomFieldDefinition[]) => void;
}

const CHOICE_TYPES = new Set<CustomFieldType>(['radio', 'checkbox', 'select']);

function generateQuestionId(): string {
  return `q_${Math.random().toString(36).slice(2, 8)}`;
}

function createDefaultField(type: CustomFieldType): CustomFieldDefinition {
  const base: CustomFieldDefinition = {
    id: generateQuestionId(),
    type,
    label: type === 'section' ? '新しいセクション' : '無題の質問',
    required: false,
  };
  if (CHOICE_TYPES.has(type)) {
    base.options = ['選択肢 1', '選択肢 2'];
  }
  if (type === 'scale') {
    base.scaleMin = 1;
    base.scaleMax = 5;
    base.scaleMinLabel = 'あてはまらない';
    base.scaleMaxLabel = 'よくあてはまる';
  }
  if (type === 'text') {
    base.maxLength = 100;
  }
  if (type === 'textarea') {
    base.maxLength = 400;
  }
  return base;
}

export function QuestionBuilder({ fields, onChange }: QuestionBuilderProps) {
  const [previewMode, setPreviewMode] = useState(false);
  const [previewValues, setPreviewValues] = useState<CustomFieldAnswers>({});

  const addField = (type: CustomFieldType = 'radio') => {
    onChange([...fields, createDefaultField(type)]);
    setPreviewMode(false);
  };

  const applyTemplate = (templateKey: string) => {
    const template = FORM_TEMPLATES[templateKey];
    if (!template) return;
    const cloned = template.fields.map((f) => ({
      ...f,
      id: generateQuestionId(),
      options: f.options ? [...f.options] : undefined,
    }));
    onChange([...fields, ...cloned]);
    setPreviewMode(false);
  };

  const updateField = (index: number, patch: Partial<CustomFieldDefinition>) => {
    const next = [...fields];
    const current = next[index];
    const updated: CustomFieldDefinition = { ...current, ...patch };

    if (patch.type) {
      if (CHOICE_TYPES.has(patch.type) && (!updated.options || updated.options.length === 0)) {
        updated.options = ['選択肢 1', '選択肢 2'];
      }
      if (patch.type === 'scale') {
        updated.scaleMin = updated.scaleMin ?? 1;
        updated.scaleMax = updated.scaleMax ?? 5;
      }
      if (patch.type === 'section') {
        updated.required = false;
      }
    }

    next[index] = updated;
    onChange(next);
  };

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const duplicateField = (index: number) => {
    const source = fields[index];
    const copy: CustomFieldDefinition = {
      ...source,
      id: generateQuestionId(),
      label: `${source.label}（コピー）`,
      options: source.options ? [...source.options] : undefined,
    };
    const next = [...fields];
    next.splice(index + 1, 0, copy);
    onChange(next);
  };

  const removeField = (index: number) => {
    onChange(fields.filter((_, i) => i !== index));
  };

  const updateOption = (fieldIndex: number, optIndex: number, value: string) => {
    const options = [...(fields[fieldIndex].options ?? [])];
    options[optIndex] = value;
    updateField(fieldIndex, { options });
  };

  const addOption = (fieldIndex: number) => {
    const options = [...(fields[fieldIndex].options ?? [])];
    if (options.length >= 30) return;
    options.push(`選択肢 ${options.length + 1}`);
    updateField(fieldIndex, { options });
  };

  const removeOption = (fieldIndex: number, optIndex: number) => {
    const options = (fields[fieldIndex].options ?? []).filter((_, i) => i !== optIndex);
    updateField(fieldIndex, { options: options.length > 0 ? options : ['選択肢 1'] });
  };

  const inputClass =
    'w-full px-3 py-1.5 text-sm text-[#132533] bg-white border border-[#cfe0ea] rounded-lg focus:border-[#0e7fa8] focus:outline-none';

  return (
    <div className="pt-4 border-t border-[#edf4f8] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#132533]">
            カスタム質問ビルダー（Googleフォーム形式）
          </h3>
          <p className="text-xs text-[#536878] mt-0.5">
            ラジオ・チェックボックス・プルダウン・5段階評価・日付・セクション見出しを自由に追加できます。回答は既存の本文欄に整理されて保存・集計されます。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPreviewMode((prev) => !prev)}
          disabled={fields.length === 0}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 ${
            previewMode
              ? 'bg-[#0e7fa8] border-[#0e7fa8] text-white'
              : 'bg-[#ebf6fb] border-[#c5e4f0] text-[#0c6587] hover:bg-[#daf0f8]'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          {previewMode ? '編集に戻る' : 'プレビュー'}
        </button>
      </div>

      {/* Quick templates */}
      {!previewMode && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#728594]">テンプレートから追加：</span>
          {Object.entries(FORM_TEMPLATES).map(([key, tpl]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyTemplate(key)}
              title={tpl.description}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#2f4354] bg-[#f2f9fc] hover:bg-[#e2f2f8] border border-[#dceaf2] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3 text-[#0e7fa8]" />
              {tpl.label}
            </button>
          ))}
        </div>
      )}

      {/* Preview Mode */}
      {previewMode ? (
        <div className="bg-white border border-[#c5e4f0] rounded-xl p-5 space-y-3">
          <p className="text-xs font-bold text-[#0c6587]">質問項目のプレビュー表示</p>
          <DynamicFieldRenderer
            fields={fields}
            values={previewValues}
            onChange={(id, val) => setPreviewValues((prev) => ({ ...prev, [id]: val }))}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {fields.length === 0 ? (
            <div className="bg-[#f9fcfe] border border-dashed border-[#c5e4f0] rounded-xl px-5 py-7 text-center">
              <p className="text-xs text-[#536878] mb-3">
                カスタム質問はまだありません。上のテンプレートまたは下のボタンから追加してください。
              </p>
              <button
                type="button"
                onClick={() => addField('radio')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0c6587] bg-white hover:bg-[#ebf6fb] border border-[#c5e4f0] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                最初の質問を追加
              </button>
            </div>
          ) : (
            fields.map((field, idx) => {
              const isChoice = CHOICE_TYPES.has(field.type);
              const isScale = field.type === 'scale';
              const isSection = field.type === 'section';

              return (
                <div
                  key={field.id}
                  className="bg-[#f9fcfe] border border-[#d4e7f2] rounded-xl p-4 space-y-3"
                >
                  {/* Top row: index, label, type selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-bold text-[#536878] mb-1">
                        {isSection ? `セクション ${idx + 1} の見出し` : `質問 ${idx + 1}`}
                      </label>
                      <input
                        type="text"
                        value={field.label}
                        maxLength={120}
                        onChange={(e) => updateField(idx, { label: e.target.value })}
                        placeholder={isSection ? 'セクション見出し' : '質問文を入力'}
                        className={`${inputClass} font-bold`}
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-[#536878] mb-1">
                        回答形式
                      </label>
                      <select
                        value={field.type}
                        onChange={(e) =>
                          updateField(idx, { type: e.target.value as CustomFieldType })
                        }
                        className={inputClass}
                      >
                        {(Object.keys(CUSTOM_FIELD_TYPE_LABELS) as CustomFieldType[]).map(
                          (typeKey) => (
                            <option key={typeKey} value={typeKey}>
                              {CUSTOM_FIELD_TYPE_LABELS[typeKey]}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Optional help text */}
                  <div>
                    <input
                      type="text"
                      value={field.helpText || ''}
                      maxLength={200}
                      onChange={(e) => updateField(idx, { helpText: e.target.value })}
                      placeholder={
                        isSection
                          ? 'セクションの説明文（任意）'
                          : '補足説明（任意）'
                      }
                      className="w-full px-3 py-1.5 text-xs text-[#2f4354] bg-white border border-[#dfedf5] rounded-lg focus:border-[#0e7fa8] focus:outline-none"
                    />
                  </div>

                  {/* Choice options editor */}
                  {isChoice && (
                    <div className="space-y-2 pl-1">
                      <p className="text-[11px] font-bold text-[#536878]">選択肢</p>
                      {(field.options ?? []).map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <span className="w-5 text-center text-xs font-mono text-[#728594]">
                            {optIdx + 1}.
                          </span>
                          <input
                            type="text"
                            value={opt}
                            maxLength={80}
                            onChange={(e) => updateOption(idx, optIdx, e.target.value)}
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() => removeOption(idx, optIdx)}
                            aria-label="選択肢を削除"
                            className="p-1.5 text-[#728594] hover:text-[#b43c3c] rounded-lg hover:bg-[#fdf2f2] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addOption(idx)}
                        className="inline-flex items-center gap-1 ml-7 text-xs font-bold text-[#0e7fa8] hover:text-[#0c6587] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        選択肢を追加
                      </button>
                    </div>
                  )}

                  {/* Scale settings */}
                  {isScale && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#536878] mb-1">最小値</label>
                        <select
                          value={field.scaleMin ?? 1}
                          onChange={(e) =>
                            updateField(idx, { scaleMin: Number(e.target.value) })
                          }
                          className={inputClass}
                        >
                          <option value={0}>0</option>
                          <option value={1}>1</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#536878] mb-1">最大値</label>
                        <select
                          value={field.scaleMax ?? 5}
                          onChange={(e) =>
                            updateField(idx, { scaleMax: Number(e.target.value) })
                          }
                          className={inputClass}
                        >
                          {[3, 4, 5, 6, 7, 10].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#536878] mb-1">左ラベル</label>
                        <input
                          type="text"
                          value={field.scaleMinLabel || ''}
                          maxLength={40}
                          onChange={(e) =>
                            updateField(idx, { scaleMinLabel: e.target.value })
                          }
                          placeholder="不満"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#536878] mb-1">右ラベル</label>
                        <input
                          type="text"
                          value={field.scaleMaxLabel || ''}
                          maxLength={40}
                          onChange={(e) =>
                            updateField(idx, { scaleMaxLabel: e.target.value })
                          }
                          placeholder="とても満足"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}

                  {/* Footer action bar */}
                  <div className="pt-2 border-t border-[#e5f0f6] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      {!isSection && (
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2f4354] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(field.required)}
                            onChange={(e) =>
                              updateField(idx, { required: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-[#0e7fa8]"
                          />
                          必須
                        </label>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveField(idx, -1)}
                        disabled={idx === 0}
                        aria-label="上へ移動"
                        className="p-1.5 text-[#536878] hover:text-[#132533] disabled:opacity-30 rounded-lg hover:bg-white cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveField(idx, 1)}
                        disabled={idx === fields.length - 1}
                        aria-label="下へ移動"
                        className="p-1.5 text-[#536878] hover:text-[#132533] disabled:opacity-30 rounded-lg hover:bg-white cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateField(idx)}
                        aria-label="質問を複製"
                        className="p-1.5 text-[#536878] hover:text-[#0c6587] rounded-lg hover:bg-white cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(idx)}
                        aria-label="質問を削除"
                        className="p-1.5 text-[#728594] hover:text-[#b43c3c] rounded-lg hover:bg-[#fdf2f2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Add question buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => addField('radio')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] leaf-shape-btn transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              質問を追加
            </button>
            <button
              type="button"
              onClick={() => addField('section')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#2f4354] bg-white hover:bg-[#f2f9fc] border border-[#cfe0ea] leaf-shape-btn transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              セクション見出しを追加
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
