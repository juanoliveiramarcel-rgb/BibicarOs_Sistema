import React, { useEffect, useState } from 'react';
import { getUnsavedKeys, UNSAVED_CHANGED_EVENT } from '../utils/safeStorage';
import { collectSyncBackupModules } from '../utils/backupValidator';
import { exportBackupFile } from '../utils/backupExport';
import { generateId } from '../utils/id';

const FRIENDLY_NAMES: Record<string, string> = {
  bibicar_os_data: 'Ordens de serviço',
  bibicar_inventory: 'Estoque',
  bibicar_bills: 'Contas a pagar/receber',
  bibicar_cash_register: 'Caixa diário',
  bibicar_mechanics: 'Mecânicos',
  bibicar_config: 'Configurações',
  bibicar_catalog_services: 'Catálogo de serviços',
  bibicar_catalog_parts: 'Catálogo de peças',
};

/**
 * Aviso persistente enquanto houver alterações que o armazenamento não confirmou.
 * Some sozinho quando a próxima gravação dessas chaves dá certo.
 */
export const UnsavedDataBanner: React.FC = () => {
  const [keys, setKeys] = useState<string[]>(() => getUnsavedKeys());
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const onChange = () => setKeys(getUnsavedKeys());
    window.addEventListener(UNSAVED_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(UNSAVED_CHANGED_EVENT, onChange);
  }, []);

  if (keys.length === 0) return null;

  const labels = keys.map((k) => FRIENDLY_NAMES[k] ?? k).join(', ');

  const exportNow = async () => {
    setExporting(true);
    try {
      await exportBackupFile(`BACKUP_NAO_SALVO_${generateId().slice(0, 8)}.json`, {
        app: 'Bibicar OS',
        exportDate: new Date().toISOString(),
        version: '2.0-unsaved',
        data: collectSyncBackupModules(),
      });
    } catch (err) {
      alert('Não foi possível exportar o backup: ' + (err as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="alert"
      className="fixed inset-x-0 top-0 z-[90] flex flex-col gap-2 bg-red-700 px-4 py-2 text-sm text-white shadow-lg sm:flex-row sm:items-center sm:justify-between"
    >
      <p>
        <strong>Alterações não gravadas:</strong> {labels}. Não feche nem recarregue esta página antes de exportar um backup.
      </p>
      <button
        type="button"
        onClick={exportNow}
        disabled={exporting}
        className="shrink-0 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        {exporting ? 'Exportando…' : 'Exportar backup agora'}
      </button>
    </div>
  );
};
