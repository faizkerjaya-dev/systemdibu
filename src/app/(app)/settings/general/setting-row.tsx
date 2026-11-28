'use client';
import { useActionState } from 'react';
import { saveSetting, type SettingState } from './actions';
import type { SettingKind } from '@/lib/pure/settings.ts';

export function SettingRow({ settingKey, label, kind, text, description, canManage }: {
  settingKey: string; label: string; kind: SettingKind; text: string; description: string; canManage: boolean;
}) {
  const [state, action, pending] = useActionState<SettingState, FormData>(saveSetting.bind(null, settingKey), {});
  const id = `set-${settingKey.replace(/\./g, '-')}`;
  return (
    <form action={action} className="grid items-start gap-2 py-3 md:grid-cols-[1fr_minmax(0,320px)_auto]">
      <div>
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        <p className="text-xs text-quiet">{description} · <code>{settingKey}</code></p>
      </div>
      <div>
        {kind === 'bool' ? (
          <select id={id} name="value" defaultValue={text} disabled={!canManage} className="input">
            <option value="true">Ya</option><option value="false">Tidak</option>
          </select>
        ) : (
          <input id={id} name="value" defaultValue={text} disabled={!canManage} className={`input ${state.error ? 'input-error' : ''}`} />
        )}
        {state.error && <p className="mt-1 text-xs font-semibold text-[#9f2318]">{state.error}</p>}
        {state.saved && <p className="mt-1 text-xs text-[#1b6b3c]">Disimpan</p>}
      </div>
      {canManage && <button className="btn" disabled={pending}>Simpan</button>}
    </form>
  );
}
