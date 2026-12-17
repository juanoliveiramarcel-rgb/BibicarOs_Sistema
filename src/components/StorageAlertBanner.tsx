import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  HardDrive,
  Download,
  X,
  RefreshCw,
  Database,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  getStorageMetrics,
  getUnlimitedStorageMetrics,
  StorageMetrics,
} from '../utils/safeStorage';
import { collectSyncBackupModules } from '../utils/backupValidator';
import { exportBackupFile } from '../utils/backupExport';
import {
  getDaysSinceLastBackup,
  getLastBackupDate,
  recordBackupExport,
} from '../utils/indexedDbStorage';
import { generateId } from '../utils/id';

interface StorageAlertBannerProps {
  onOpenSettings?: () => void;
}

const BACKUP_REMINDER_DAYS = 7;

export const StorageAlertBanner: React.FC<StorageAlertBannerProps> = ({ onOpenSettings }) => {
  const [metrics, setMetrics] = useState<StorageMetrics>(() => getStorageMetrics());
  const [isCriticalError, setIsCriticalError] = useState(false);
  const [isDiskFullError, setIsDiskFullError] = useState(false);
  const [errorDetailMessage, setErrorDetailMessage] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isReminderDismissed, setIsReminderDismissed] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [daysSinceBackup, setDaysSinceBackup] = useState<number | null>(() => getDaysSinceLastBackup());
  const [lastBackupDate, setLastBackupDate] = useState<string | null>(() => getLastBackupDate());

  const refreshMetrics = () => {
    void getUnlimitedStorageMetrics().then((realMetrics) => {
      setMetrics(realMetrics);
    });
  };

  // Escuta erros reais de gravação no armazenamento (IndexedDB / disco Electron) e atualizações de backup
  useEffect(() => {
    refreshMetrics();

    const handleStorageError = (e: Event) => {
      const customEvent = e as CustomEvent<{
        key: string;
        isDiskFull?: boolean;
        isQuotaError?: boolean;
        error?: string;
        metrics?: StorageMetrics;
      }>;
      if (customEvent.detail) {
        setIsCriticalError(true);
        setIsDiskFullError(Boolean(customEvent.detail.isDiskFull || customEvent.detail.isQuotaError));
        setErrorDetailMessage(customEvent.detail.error || null);
        setFailedKey(customEvent.detail.key);
        if (customEvent.detail.metrics) {
          setMetrics(customEvent.detail.metrics);
        } else {
          refreshMetrics();
        }
        setIsDismissed(false);
      }
    };

    const handleBackupUpdated = () => {
      setDaysSinceBackup(getDaysSinceLastBackup());
      setLastBackupDate(getLastBackupDate());
      setIsReminderDismissed(true);
    };

    window.addEventListener('bibicar:storage-error', handleStorageError);
    window.addEventListener('bibicar:backup-updated', handleBackupUpdated);
    return () => {
      window.removeEventListener('bibicar:storage-error', handleStorageError);
      window.removeEventListener('bibicar:backup-updated', handleBackupUpdated);
    };
  }, []);

  // Atualiza métricas reais de HD/SSD periodicamente de forma leve
  useEffect(() => {
    const interval = setInterval(() => {
      refreshMetrics();
      setDaysSinceBackup(getDaysSinceLastBackup());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleEmergencyBackup = async () => {
    try {
      const backupData = {
        app: 'Bibicar OS',
        exportDate: new Date().toISOString(),
        version: '2.0-emergency',
        data: collectSyncBackupModules(),
      };

      const shortId = generateId().slice(0, 8);
      const saved = await exportBackupFile(
        `BACKUP_BIBICAR_${new Date().toISOString().split('T')[0]}_${shortId}.json`,
        backupData
      );
      if (!saved) return;
      await recordBackupExport();
    } catch (err) {
      console.error('Erro ao gerar backup de emergência:', err);
    }
  };

  const showStorageAlert = (isCriticalError || metrics.isNearLimit) && !isDismissed;
  const needsPeriodicBackup =
    !showStorageAlert &&
    !isReminderDismissed &&
    (daysSinceBackup === null || daysSinceBackup >= BACKUP_REMINDER_DAYS);

  if (!showStorageAlert && !needsPeriodicBackup) return null;

  return (
    <>
      {showStorageAlert ? (
        <div
          className={`w-full z-40 border-b px-4 py-2.5 transition-all duration-200 ${
            isCriticalError || metrics.isCritical
              ? 'bg-red-950/95 border-red-700 text-red-100 shadow-lg shadow-red-950/50'
              : 'bg-amber-950/90 border-amber-700 text-amber-100'
          }`}
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <div
                className={`p-1.5 rounded-full shrink-0 ${
                  isCriticalError || metrics.isCritical ? 'bg-red-600 text-white animate-pulse' : 'bg-amber-600 text-white'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="font-bold">
                  {isCriticalError
                    ? isDiskFullError
                      ? '⚠️ Falha ao Gravar no Disco: Espaço Livre Insuficiente!'
                      : '⚠️ Falha ao Gravar Dados no Armazenamento Local!'
                    : '⚠️ Atenção: Pouco Espaço Livre no HD/SSD'}
                </span>
                <p className="opacity-90 text-xs truncate">
                  {isCriticalError
                    ? `Não foi possível salvar '${failedKey || 'dados'}' no armazenamento persistente.${errorDetailMessage ? ` (${errorDetailMessage})` : ''} Baixe um backup JSON imediatamente.`
                    : `Restam apenas ${metrics.freeGB !== null ? `${metrics.freeGB} GB` : 'poucos MB'} livres no disco do sistema.`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
              <button
                onClick={handleEmergencyBackup}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white font-semibold shadow text-xs transition"
                title="Baixar cópia de segurança em arquivo JSON imediatamente"
              >
                <Download className="w-3.5 h-3.5" />
                Backup de Emergência
              </button>
              <button
                onClick={() => {
                  refreshMetrics();
                  setShowDetailsModal(true);
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs transition"
              >
                <HardDrive className="w-3.5 h-3.5" />
                Diagnóstico
              </button>
              <button
                onClick={() => setIsDismissed(true)}
                className="p-1 hover:bg-white/10 rounded text-slate-300 transition"
                title="Fechar aviso temporariamente"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full z-40 border-b px-4 py-2 bg-slate-800 border-slate-700 text-slate-100 no-print">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">
                {daysSinceBackup === null
                  ? 'Lembrete de Segurança: Você ainda não exportou uma cópia de segurança (.json) para o seu computador.'
                  : `Lembrete de Segurança: Seu último backup foi há ${daysSinceBackup} dia(s). Exporte uma cópia atualizada para evitar perda de dados.`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleEmergencyBackup}
                className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar Backup Agora
              </button>
              {onOpenSettings && (
                <button
                  onClick={onOpenSettings}
                  className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs transition"
                >
                  Configurações
                </button>
              )}
              <button
                onClick={() => setIsReminderDismissed(true)}
                className="p-1 hover:bg-white/10 rounded text-slate-400 hover:text-white transition"
                title="Lembrar depois"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalhes do Armazenamento em Disco */}
      {showDetailsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-w-lg w-full p-6 text-slate-100">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-red-500" />
                <h3 className="font-bold text-lg">Armazenamento Local (HD / SSD)</h3>
              </div>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Barra de progresso relativa ao disco real */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">
                    Base Bibicar ({metrics.storageBackend === 'electron-disk' ? 'Disco Nativo' : 'IndexedDB'}):
                  </span>
                  <span className="font-bold text-slate-200">
                    {metrics.usedMB} MB usados
                    {metrics.freeGB !== null ? ` · ${metrics.freeGB} GB livres no HD/SSD` : ' · Sem limite de 5 MB'}
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden border border-slate-700">
                  <div
                    className={`h-full transition-all duration-300 ${
                      metrics.isCritical
                        ? 'bg-red-500'
                        : metrics.isNearLimit
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(2, Math.min(100, metrics.percentageUsed))}%` }}
                  />
                </div>
              </div>

              {/* Status geral */}
              <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700 text-xs space-y-1">
                {!metrics.isNearLimit && !metrics.isCritical ? (
                  <div className="flex items-center gap-2 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Armazenamento sem limite de 5 MB — limitado apenas pelo espaço livre no HD/SSD.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-amber-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Atenção: O espaço livre em disco está baixo. Libere espaço no HD/SSD e exporte um backup.
                    </span>
                  </div>
                )}
                {metrics.dataPath && (
                  <div className="text-[11px] text-slate-400 pl-6 truncate" title={metrics.dataPath}>
                    Pasta de dados: {metrics.dataPath}
                  </div>
                )}
                <div className="text-[11px] text-slate-400 pl-6">
                  {lastBackupDate
                    ? `Último backup manual exportado em ${new Date(lastBackupDate).toLocaleString('pt-BR')}.`
                    : 'Nenhum backup manual exportado até o momento.'}
                </div>
              </div>

              {/* Tabela de chaves */}
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2">
                  Consumo por Módulo do Sistema
                </span>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-800 divide-y divide-slate-800 bg-slate-950/50">
                  {metrics.keyBreakdown.map((item) => (
                    <div key={item.key} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-mono text-slate-300 truncate max-w-[240px]">{item.key}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">{item.kb} KB</span>
                        <span className="text-slate-500 font-mono text-[11px] w-12 text-right">
                          {item.percent}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Botões de Ação */}
              <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-800">
                <button
                  onClick={refreshMetrics}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Recalcular
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleEmergencyBackup}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-xs shadow transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Backup JSON
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
