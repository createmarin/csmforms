import type {
  CustomFieldAnswers,
  CustomFieldDefinition,
} from '../types/forms';

interface DynamicFieldRendererProps {
  fields: CustomFieldDefinition[];
  values: CustomFieldAnswers;
  onChange: (fieldId: string, value: string | string[]) => void;
  disabled?: boolean;
}

/**
 * Renders Google Forms-style custom questions:
 * text, textarea, radio, checkbox, select, scale, date, and section heading.
 */
export function DynamicFieldRenderer({
  fields,
  values,
  onChange,
  disabled = false,
}: DynamicFieldRendererProps) {
  if (!fields.length) return null;

  const baseInputClass =
    'w-full px-3.5 py-2.5 text-sm text-[#132533] bg-white border border-[#cfe0ea] rounded-xl focus:border-[#0e7fa8] focus:outline-none transition-colors disabled:bg-[#f4f8fb] disabled:text-[#728594]';

  return (
    <div className="space-y-4">
      {fields.map((field) => {
        const currentValue = values[field.id];
        const fieldHtmlId = `custom-field-${field.id}`;

        if (field.type === 'section') {
          return (
            <div
              key={field.id}
              className="pt-4 pb-2 border-b border-[#c5e4f0]"
            >
              <h3 className="text-base font-bold text-[#0c6587]">
                {field.label}
              </h3>
              {field.helpText && (
                <p className="mt-1 text-xs text-[#536878] leading-relaxed">
                  {field.helpText}
                </p>
              )}
            </div>
          );
        }

        const scaleMin = field.scaleMin ?? 1;
        const scaleMax = field.scaleMax ?? 5;
        const scaleValues =
          field.type === 'scale'
            ? Array.from(
                { length: Math.max(1, scaleMax - scaleMin + 1) },
                (_, idx) => scaleMin + idx,
              )
            : [];

        return (
          <div
            key={field.id}
            className="bg-[#f9fcfe] border border-[#dfedf5] rounded-xl p-4 sm:p-5 space-y-2.5"
          >
            <div>
              <label
                htmlFor={
                  field.type === 'radio' ||
                  field.type === 'checkbox' ||
                  field.type === 'scale'
                    ? undefined
                    : fieldHtmlId
                }
                className="block text-sm font-bold text-[#132533]"
              >
                {field.label}
                {field.required ? (
                  <span className="ml-2 text-xs font-normal text-[#0e7fa8]">必須</span>
                ) : (
                  <span className="ml-2 text-xs font-normal text-[#728594]">任意</span>
                )}
              </label>

              {field.helpText && (
                <p className="mt-1 text-xs text-[#536878] leading-relaxed">
                  {field.helpText}
                </p>
              )}
            </div>

            {field.type === 'text' && (
              <input
                id={fieldHtmlId}
                type="text"
                value={typeof currentValue === 'string' ? currentValue : ''}
                onChange={(e) => onChange(field.id, e.target.value)}
                placeholder={field.placeholder || '回答を入力'}
                maxLength={field.maxLength ?? 200}
                required={field.required}
                disabled={disabled}
                className={baseInputClass}
              />
            )}

            {field.type === 'textarea' && (
              <div>
                <textarea
                  id={fieldHtmlId}
                  rows={4}
                  value={typeof currentValue === 'string' ? currentValue : ''}
                  onChange={(e) => onChange(field.id, e.target.value)}
                  placeholder={field.placeholder || '回答を入力'}
                  maxLength={field.maxLength ?? 600}
                  required={field.required}
                  disabled={disabled}
                  className={`${baseInputClass} leading-relaxed`}
                />
                <p className="mt-1 text-right text-[11px] font-mono tabular-nums text-[#728594]">
                  {(typeof currentValue === 'string' ? currentValue.length : 0)} / {field.maxLength ?? 600}
                </p>
              </div>
            )}

            {field.type === 'date' && (
              <input
                id={fieldHtmlId}
                type="date"
                value={typeof currentValue === 'string' ? currentValue : ''}
                onChange={(e) => onChange(field.id, e.target.value)}
                required={field.required}
                disabled={disabled}
                className={`${baseInputClass} max-w-xs font-mono tabular-nums`}
              />
            )}

            {field.type === 'select' && (
              <select
                id={fieldHtmlId}
                value={typeof currentValue === 'string' ? currentValue : ''}
                onChange={(e) => onChange(field.id, e.target.value)}
                required={field.required}
                disabled={disabled}
                className={baseInputClass}
              >
                <option value="">選択してください</option>
                {(field.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}

            {field.type === 'radio' && (
              <div className="space-y-2 pt-0.5" role="radiogroup" aria-label={field.label}>
                {(field.options ?? []).map((opt) => {
                  const selected = currentValue === opt;
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm border rounded-xl transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#ebf6fb] border-[#6ec2df] text-[#132533] font-bold'
                          : 'bg-white border-[#dceaf2] text-[#2f4354] hover:border-[#99d3e8]'
                      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="radio"
                        name={fieldHtmlId}
                        value={opt}
                        checked={selected}
                        onChange={() => onChange(field.id, opt)}
                        disabled={disabled}
                        className="w-4 h-4 accent-[#0e7fa8] shrink-0"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {field.type === 'checkbox' && (
              <div className="space-y-2 pt-0.5">
                {(field.options ?? []).map((opt) => {
                  const selectedList = Array.isArray(currentValue) ? currentValue : [];
                  const checked = selectedList.includes(opt);
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm border rounded-xl transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#ebf6fb] border-[#6ec2df] text-[#132533] font-bold'
                          : 'bg-white border-[#dceaf2] text-[#2f4354] hover:border-[#99d3e8]'
                      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...selectedList, opt]
                            : selectedList.filter((v) => v !== opt);
                          onChange(field.id, next);
                        }}
                        className="w-4 h-4 accent-[#0e7fa8] rounded shrink-0"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {field.type === 'scale' && (
              <div className="pt-1">
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="radiogroup"
                  aria-label={field.label}
                >
                  {scaleValues.map((num) => {
                    const strNum = String(num);
                    const selected = currentValue === strNum;
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange(field.id, strNum)}
                        aria-pressed={selected}
                        className={`w-10 h-10 rounded-xl font-mono text-sm font-bold tabular-nums border transition-colors cursor-pointer disabled:opacity-50 ${
                          selected
                            ? 'bg-[#0e7fa8] border-[#0e7fa8] text-white'
                            : 'bg-white border-[#cfe0ea] text-[#2f4354] hover:border-[#58bde0] hover:bg-[#f2f9fc]'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
                {(field.scaleMinLabel || field.scaleMaxLabel) && (
                  <div className="mt-2 flex items-center justify-between text-xs text-[#536878]">
                    <span>{field.scaleMinLabel || ''}</span>
                    <span>{field.scaleMaxLabel || ''}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
