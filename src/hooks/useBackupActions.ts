import { validateAndParseBackup, restoreBackupUnlimited } from '../utils/backupValidator';
import { BackupCancelledError, exportBackupFile, resolveBackupContent } from '../utils/backupExport';
import { recordBackupExport } from '../utils/indexedDbStorage';
import { buildFullBackup, applyRestoredData, type BackupSnapshot, type RestoreSetters } from '../utils/backupPayload';

/** Forma do diálogo global da aplicação. */
export interface AppDialogState {
  isOpen: boolean;
  title: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'confirm';
  onConfirm?: () => void;
}

type Options = BackupSnapshot & RestoreSetters & { setDialog: (d: AppDialogState) => void };

/** Ações de exportar e importar o backup completo. A lógica pura está em utils/backupPayload. */
export function useBackupActions(opts: Options) {
  const { setDialog, ...rest } = opts;
  const snapshot: BackupSnapshot = rest;

  const handleExportBackup = async () => {
    try {
      const fullBackup = buildFullBackup(snapshot);
      const saved = await exportBackupFile(
        `Backup_Completo_Bibicar_OS_${new Date().toISOString().split('T')[0]}.json`,
        fullBackup
      );
      if (!saved) return;
      await recordBackupExport();
    } catch (err) {
      console.warn('[Bibicar OS] Falha ao exportar cópia de segurança:', err);
      setDialog({
        isOpen: true,
        title: 'Falha no Backup',
        message: 'Ocorreu um erro ao gerar a cópia de segurança.',
        type: 'error',
      });
    }
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const rawContent = e.target?.result as string;
        let content: string;
        try {
          content = await resolveBackupContent(rawContent);
        } catch (err) {
          if (err instanceof BackupCancelledError) return;
          throw err;
        }
        const validation = validateAndParseBackup(content);

        if (!validation.valid) {
          setDialog({ isOpen: true, title: 'Arquivo Inválido', message: validation.error, type: 'error' });
          return;
        }

        const atomicResult = await restoreBackupUnlimited(validation);
        if (!atomicResult.success) {
          setDialog({
            isOpen: true,
            title: 'Restauração Abortada',
            message: atomicResult.error || 'Falha ao gravar backup. Os dados anteriores foram preservados.',
            type: 'error',
          });
          return;
        }

        applyRestoredData(validation.parsedData as Record<string, unknown>, rest);

        setDialog({
          isOpen: true,
          title:
            validation.format === 'legacy_orders'
              ? 'Backup de OS Restaurado!'
              : 'Backup Completo Restaurado!',
          message: `Restauração atômica concluída com sucesso! ${atomicResult.restoredModulesCount} módulo(s) de dados foram validados e sincronizados.`,
          type: 'success',
        });
      } catch (err) {
        console.warn('[Bibicar OS] Falha na interpretação do arquivo JSON de backup:', err);
        setDialog({
          isOpen: true,
          title: 'Erro de Leitura',
          message: 'Não foi possível ler o arquivo JSON de backup. Verifique se o arquivo está corrompido.',
          type: 'error',
        });
      }
    };
    reader.readAsText(file);
  };

  return { handleExportBackup, handleImportBackup };
}
