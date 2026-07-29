import React from 'react';
import { Check, X, ShieldAlert } from 'lucide-react';

interface Props {
  password: string;
}

export const PasswordStrengthMeter: React.FC<Props> = ({ password }) => {
  const hasLength = password.length >= 12;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const criteria = [
    { label: 'At least 12 characters', valid: hasLength },
    { label: 'Uppercase letter (A-Z)', valid: hasUpper },
    { label: 'Lowercase letter (a-z)', valid: hasLower },
    { label: 'Number (0-9)', valid: hasNumber },
    { label: 'Special character (!@#$...)', valid: hasSpecial },
  ];

  const validCount = criteria.filter((c) => c.valid).length;

  const getStrengthLabel = () => {
    if (password.length === 0) return { label: 'Empty', color: 'bg-slate-700', width: '0%' };
    if (validCount <= 2) return { label: 'Weak', color: 'bg-red-500', width: '25%' };
    if (validCount <= 4) return { label: 'Moderate', color: 'bg-yellow-500', width: '65%' };
    return { label: 'Strong (OWASP Aligned)', color: 'bg-emerald-500', width: '100%' };
  };

  const strength = getStrengthLabel();

  return (
    <div className="mt-3 p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-xs space-y-2">
      <div className="flex justify-between items-center text-slate-300 font-medium">
        <span>Password Strength:</span>
        <span className={validCount === 5 ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
          {strength.label}
        </span>
      </div>

      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${strength.color}`}
          style={{ width: strength.width }}
        ></div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
        {criteria.map((item, idx) => (
          <div key={idx} className="flex items-center space-x-1.5">
            {item.valid ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            ) : (
              <X className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
            )}
            <span className={item.valid ? 'text-slate-200' : 'text-slate-500'}>
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
