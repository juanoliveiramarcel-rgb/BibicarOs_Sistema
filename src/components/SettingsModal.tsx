import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Save,
  Building,
  ShieldCheck,
  Upload,
  Trash2,
  Image as ImageIcon,
  Camera,
  Database,
  Download,
  RefreshCw,
  FileText,
  HardDrive,
} from 'lucide-react';
import { WorkshopConfig } from '../types';
import { optimizeImageFile } from '../utils/imageOptimizer';
import {
  BackupCancelledError,
  exportBackupFile,
  resolveBackupContent,
} from '../utils/backupExport';
import {
  getStorageMetrics,
  getUnlimitedStorageMetrics,
  StorageMetrics,
} from '../utils/safeStorage';
import {
  validateAndParseBackup,
  restoreBackupUnlimited,
  collectSyncBackupModules,
} from '../utils/backupValidator';
import { recordBackupExport, getLastBackupDate } from '../utils/indexedDbStorage';
import {
  AUTOLOCK_OPTIONS,
  VAULT_MIN_PIN_LENGTH,
  getAutoLockMinutes,
  isVaultEnabled,
  setAutoLockMinutes,
} from '../utils/vault';
import { disableVault, enableVault } from '../utils/vaultService';
import { askSecret } from '../utils/secretPrompt';
import { isDesktopApp } from '../utils/diskStorage';
import { fetchAddressByCep, maskCep } from '../utils/formatters';
import { onlyDigits, validateCpfOrCnpj } from '../utils/documentValidation';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: WorkshopConfig;
  onSaveConfig: (newConfig: WorkshopConfig) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
}) => {
  const [formData, setFormData] = useState<WorkshopConfig>({ ...config });
  const [dragActive, setDragActive] = useState(false);
  const [, setIsCompressingLogo] = useState(false);
  const [storageMetrics, setStorageMetrics] = useState<StorageMetrics>(() => getStorageMetrics());
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => getLastBackupDate());
  const [vaultOn, setVaultOn] = useState<boolean>(() => isVaultEnabled());
  const [vaultBusy, setVaultBusy] = useState(false);
  const [autoLock, setAutoLockState] = useState<number>(() => getAutoLockMinutes());
  const [isSearchingCep, setIsSearchingCep] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const refreshDiskMetrics = () => {
    void getUnlimitedStorageMetrics().then((real) => {
      setStorageMetrics(real);
    });
  };

  useEffect(() => {
    if (isOpen) {
      setFormData({ ...config });
      refreshDiskMetrics();
    }
  }, [isOpen, config]);

  const handleWorkshopCepChange = async (val: string) => {
    const masked = maskCep(val);
    setFormData((prev) => ({ ...prev, cep: masked }));
    const clean = val.replace(/\D/g, '');
    if (clean.length === 8) {
      setIsSearchingCep(true);
      try {
        const addr = await fetchAddressByCep(clean);
        if (addr && !addr.erro) {
          setFormData((prev) => ({
            ...prev,
            cep: masked,
            endereco: addr.logradouro || prev.endereco,
            bairro: addr.bairro || prev.bairro,
            cidade: addr.localidade || prev.cidade,
            uf: addr.uf || prev.uf,
            codigoMunicipio: addr.ibge || prev.codigoMunicipio,
          }));
        }
      } finally {
        setIsSearchingCep(false);
      }
    }
  };

  const handleEnableVault = async () => {
    const answer = await askSecret({
      title: 'Criar senha de acesso',
      description:
        'Ela será pedida sempre que o Bibicar OS for aberto neste navegador, e os dados serão guardados cifrados. ' +
        'Se a senha for esquecida, os dados deste navegador só poderão ser recuperados com um backup e a senha dele.',
      confirm: true,
      minLength: VAULT_MIN_PIN_LENGTH,
      submitLabel: 'Ativar senha',
    });
    if (!answer || answer.kind !== 'password') return;

    setVaultBusy(true);
    const result = await enableVault(answer.value);
    setVaultBusy(false);
    if (result.success) {
      setVaultOn(true);
      alert('Senha de acesso ativada. Os dados deste navegador agora estão cifrados.');
    } else {
      alert(`Não foi possível ativar a senha de acesso.\n${result.error ?? ''}`);
    }
  };

  const handleDisableVault = async () => {
    const answer = await askSecret({
      title: 'Desativar senha de acesso',
      description: 'Informe a senha de acesso atual. Os dados deste navegador voltam a ser guardados sem cifra.',
      submitLabel: 'Desativar',
    });
    if (!answer || answer.kind !== 'password') return;

    setVaultBusy(true);
    const result = await disableVault(answer.value);
    setVaultBusy(false);
    if (result.success) {
      setVaultOn(false);
      alert('Senha de acesso desativada.');
    } else {
      alert(`Não foi possível desativar a senha de acesso.\n${result.error ?? ''}`);
    }
  };

  const handleExportFullBackup = async () => {
    try {
      const fullBackup = {
        app: 'Bibicar OS',
        exportDate: new Date().toISOString(),
        version: '2.0',
        data: collectSyncBackupModules(),
      };

      const saved = await exportBackupFile(
        `Backup_Completo_Bibicar_OS_${new Date().toISOString().split('T')[0]}.json`,
        fullBackup
      );
      if (!saved) return;
      const savedTs = await recordBackupExport();
      setLastBackupAt(savedTs);
    } catch (err) {
      alert('Erro ao exportar backup: ' + (err as Error).message);
    }
  };

  const handleRestoreFullBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const raw = event.target?.result as string;
        let content: string;
        try {
          content = await resolveBackupContent(raw);
        } catch (err) {
          if (err instanceof BackupCancelledError) return;
          throw err;
        }
        const validation = validateAndParseBackup(content);

        if (!validation.valid) {
          alert(`❌ Arquivo de backup inválido:\n${validation.error}`);
          return;
        }

        const confirmRestore = window.confirm(
          '⚠️ ATENÇÃO: Esta ação substituirá os dados atuais do sistema (Ordens de Serviço, Estoque, Financeiro e Configurações) pelas informações validadas do arquivo selecionado.\n\nDeseja realmente restaurar este backup?'
        );

        if (confirmRestore) {
          const result = await restoreBackupUnlimited(validation);
          if (!result.success) {
            alert(`⚠️ ${result.error}`);
            return;
          }
          alert(
            `✅ Backup restaurado com sucesso (${result.restoredModulesCount} módulo(s))! A página será atualizada.`
          );
          window.location.reload();
        }
      } catch (err) {
        alert('Erro ao processar arquivo de backup: ' + (err as Error).message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (!isOpen) return null;

  const handleFileProcess = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      return;
    }

    try {
      setIsCompressingLogo(true);
      const optimizedBase64 = await optimizeImageFile(file, {
        maxWidth: 320,
        maxHeight: 320,
        quality: 0.82,
        preferredMimeType: 'image/jpeg',
      });
      setFormData((prev) => ({ ...prev, logoUrl: optimizedBase64 }));
      refreshDiskMetrics();
    } catch (err) {
      console.error('[SettingsModal] Erro ao otimizar logotipo:', err);
      alert('Não foi possível processar a imagem do logotipo. Tente outro arquivo.');
    } finally {
      setIsCompressingLogo(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileProcess(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start overflow-y-auto p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-6 overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-red-600 p-2 rounded-lg text-white">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-lg leading-tight">
                Dados da Oficina & Garantia
              </h2>
              <p className="text-xs text-slate-400">
                Informações que constam nos cabeçalhos impressos e mensagens
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Workshop Logo / Photo Section */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-red-600" />
                <span>Foto / Logotipo / Ícone da Oficina</span>
              </label>
              {formData.logoUrl && (
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Foto ativa
                </span>
              )}
            </div>

            <p className="text-[11px] text-slate-500 mb-3">
              Esta foto ou logotipo será exibida no topo do sistema, no cabeçalho das Ordens de Serviço impressas (A4), orçamentos e etiquetas.
            </p>

            {/* Hidden file input */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
            />

            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              {/* Photo Preview Container */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`relative w-24 h-24 rounded-xl border-2 cursor-pointer transition-all flex flex-col items-center justify-center p-1 overflow-hidden shrink-0 group ${
                  dragActive
                    ? 'border-red-500 bg-red-50/50 scale-102'
                    : formData.logoUrl
                    ? 'border-slate-300 bg-white shadow-xs hover:border-red-500'
                    : 'border-dashed border-slate-300 bg-white hover:border-red-500 hover:bg-slate-100'
                }`}
                title="Clique para escolher foto ou arraste um arquivo"
              >
                {formData.logoUrl ? (
                  <>
                    <img
                      src={formData.logoUrl}
                      alt="Logo Oficina"
                      className="w-full h-full object-contain"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-semibold">
                      <Upload className="w-4 h-4 mb-0.5" />
                      Trocar
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 group-hover:text-red-600 transition-colors">
                    <ImageIcon className="w-6 h-6 mb-1" />
                    <span className="text-[9px] font-bold text-center leading-tight">
                      Adicionar Foto
                    </span>
                  </div>
                )}
              </div>

              {/* Upload & Action Controls */}
              <div className="flex-1 space-y-2 w-full">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 hover:border-slate-400 text-slate-700 text-xs font-semibold rounded-lg shadow-2xs transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-red-600" />
                    <span>{formData.logoUrl ? 'Escolher outra foto' : 'Enviar foto do computador'}</span>
                  </button>

                  {formData.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, logoUrl: undefined })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remover foto</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Ou insira a URL direta da imagem (opcional):
                  </label>
                  <input
                    type="url"
                    value={formData.logoUrl?.startsWith('data:') ? '' : formData.logoUrl || ''}
                    placeholder="https://exemplo.com/logo.png"
                    onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value.trim() || undefined })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                  />
                  {formData.logoUrl?.startsWith('data:') && (
                    <p className="text-[10px] text-emerald-600 mt-0.5">
                      ✓ Imagem carregada do dispositivo (salva localmente)
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome Fantasia da Oficina
              </label>
              <input
                type="text"
                value={formData.nome}
                onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Razão Social
              </label>
              <input
                type="text"
                value={formData.razaoSocial}
                onChange={(e) => setFormData({ ...formData, razaoSocial: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                CNPJ
              </label>
              <input
                type="text"
                value={formData.cnpj}
                onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
              {onlyDigits(formData.cnpj).length > 0 &&
                (() => {
                  const check = validateCpfOrCnpj(formData.cnpj);
                  if (check.valid && check.type === 'CNPJ') return null;
                  return (
                    <span className="mt-1 block text-[10px] text-rose-600 font-semibold">
                      {check.type === 'CPF'
                        ? 'Para a oficina, informe um CNPJ válido (14 dígitos).'
                        : check.reason}
                    </span>
                  );
                })()}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Inscrição Estadual (IE)
              </label>
              <input
                type="text"
                value={formData.inscricaoEstadual}
                onChange={(e) => setFormData({ ...formData, inscricaoEstadual: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Inscrição Municipal (IM)
              </label>
              <input
                type="text"
                value={formData.inscricaoMunicipal || ''}
                placeholder="Referência cadastral municipal (IM)"
                onChange={(e) => setFormData({ ...formData, inscricaoMunicipal: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                CEP da Oficina {isSearchingCep && <span className="text-[10px] text-red-600">(Buscando...)</span>}
              </label>
              <input
                type="text"
                value={formData.cep || ''}
                onChange={(e) => {
                  void handleWorkshopCepChange(e.target.value);
                }}
                placeholder="00000-000"
                maxLength={9}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Logradouro / Endereço da Oficina
              </label>
              <input
                type="text"
                value={formData.endereco}
                onChange={(e) => setFormData({ ...formData, endereco: e.target.value })}
                placeholder="Rua, Avenida, etc."
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Número
              </label>
              <input
                type="text"
                value={formData.numero || ''}
                onChange={(e) => setFormData({ ...formData, numero: e.target.value })}
                placeholder="Ex: 120 ou S/N"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bairro
              </label>
              <input
                type="text"
                value={formData.bairro || ''}
                onChange={(e) => setFormData({ ...formData, bairro: e.target.value })}
                placeholder="Ex: Centro"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cidade / Município
              </label>
              <input
                type="text"
                value={formData.cidade || ''}
                onChange={(e) => setFormData({ ...formData, cidade: e.target.value })}
                placeholder="Ex: Belo Horizonte"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UF
              </label>
              <input
                type="text"
                value={formData.uf || ''}
                onChange={(e) => setFormData({ ...formData, uf: e.target.value.toUpperCase() })}
                placeholder="MG"
                maxLength={2}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold uppercase text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cód. IBGE Município (7 díg.)
              </label>
              <input
                type="text"
                value={formData.codigoMunicipio || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    codigoMunicipio: e.target.value.replace(/\D/g, '').slice(0, 7),
                  })
                }
                placeholder="Ex: 3106200"
                maxLength={7}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Telefone Fixo
              </label>
              <input
                type="text"
                value={formData.telefone}
                onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                WhatsApp Oficial
              </label>
              <input
                type="text"
                value={formData.whatsapp}
                onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                placeholder="11999999999"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                E-mail de Contato
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Garantias & Validades Legais</span>
            </h3>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Validade do Orçamento (Dias)
                </label>
                <input
                  type="number"
                  min="1"
                  value={formData.prazoValidadeOrcamentoDias}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      prazoValidadeOrcamentoDias: Math.max(1, parseInt(e.target.value, 10) || 10),
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prazo de Garantia (Dias CDC)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.prazoGarantiaDias}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      prazoGarantiaDias: Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Texto do Termo de Garantia e Responsabilidade (Impresso no Rodapé)
              </label>
              <textarea
                rows={3}
                value={formData.termoGarantia}
                onChange={(e) => setFormData({ ...formData, termoGarantia: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:outline-none leading-relaxed"
              />
            </div>
          </div>

          {/* Internal Tax / Cadastral References Section (No XML / No Fiscal Emission) */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-amber-600" />
                <span>Referências Cadastrais Internas (Sem Emissão Fiscal)</span>
              </h3>
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                XML e SEFAZ desativados
              </span>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              O Bibicar OS <strong>não emite NF-e nem NFS-e</strong>, não gera XML fiscal e não se comunica com a SEFAZ ou prefeituras. Estes campos servem apenas como referência cadastral interna para conferência antes de lançar dados em um sistema emissor apropriado.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Regime Tributário (Referência)
                </label>
                <select
                  value={formData.regimeTributario || 'SIMPLES_NACIONAL'}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      regimeTributario: e.target.value as any,
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                >
                  <option value="SIMPLES_NACIONAL">Simples Nacional (ME / EPP)</option>
                  <option value="SIMPLES_MEI">MEI (Microempreendedor Individual)</option>
                  <option value="LUCRO_PRESUMIDO">Lucro Presumido</option>
                  <option value="LUCRO_REAL">Lucro Real</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CFOP de Referência para Peças
                </label>
                <input
                  type="text"
                  value={formData.cfopPadraoPecas || '5102'}
                  placeholder="Ex: 5102 ou 5405"
                  onChange={(e) => setFormData({ ...formData, cfopPadraoPecas: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Segurança de Acesso (PWA) */}
          {!isDesktopApp() && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                Segurança de Acesso
              </h3>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {vaultOn
                  ? 'Senha de acesso ativa: os dados deste navegador estão cifrados e o app pede a senha ao abrir.'
                  : 'Opcional. Com a senha de acesso ativa, os dados deste navegador ficam cifrados e o app pede a senha ao abrir.'}
              </p>
              {vaultOn && (
                <label className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                  Bloquear automaticamente após
                  <select
                    value={autoLock}
                    onChange={(e) => {
                      const minutes = Number(e.target.value);
                      setAutoLockMinutes(minutes);
                      setAutoLockState(minutes);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    {AUTOLOCK_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m === 0 ? 'nunca' : `${m} minutos sem uso`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {!vaultOn ? (
                  <button
                    type="button"
                    disabled={vaultBusy}
                    onClick={handleEnableVault}
                    className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    Ativar senha de acesso
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                    >
                      Bloquear agora
                    </button>
                    <button
                      type="button"
                      disabled={vaultBusy}
                      onClick={handleDisableVault}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Desativar senha de acesso
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Backup & Restoration Section */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-4 h-4 text-blue-600" />
                <span>Cópia de Segurança & Restauração (Backup Completo)</span>
              </h3>
              <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                100% Offline
              </span>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Exporte uma cópia completa de todos os dados do Bibicar OS (Ordens de Serviço, Estoque, Peças, Caixa Diário, Contas a Pagar/Receber e Configurações) para um arquivo .JSON seguro no seu computador.
            </p>

            {/* Hidden file input for restore */}
            <input
              type="file"
              ref={backupInputRef}
              onChange={handleRestoreFullBackup}
              accept=".json"
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleExportFullBackup}
                className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-300 hover:border-slate-400 rounded-xl transition text-left flex items-start gap-3 group"
              >
                <div className="p-2 bg-blue-100 text-blue-700 rounded-lg group-hover:scale-105 transition-transform shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Exportar Cópia de Segurança
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Gera um arquivo .json com todos os dados locais
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="p-3 bg-amber-50/60 hover:bg-amber-100/60 border border-amber-200 hover:border-amber-300 rounded-xl transition text-left flex items-start gap-3 group"
              >
                <div className="p-2 bg-amber-100 text-amber-800 rounded-lg group-hover:scale-105 transition-transform shrink-0">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-amber-950">
                    Restaurar Backup
                  </div>
                  <div className="text-[10px] text-amber-700 mt-0.5">
                    Recupera dados de um arquivo .json salvo
                  </div>
                </div>
              </button>
            </div>

            {/* Diagnóstico de Armazenamento em Disco (HD/SSD) */}
            <div className="p-3 bg-slate-100/80 rounded-xl border border-slate-200 text-xs mt-2">
              <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                <span className="font-bold text-slate-700 flex items-center gap-1.5 text-[11px]">
                  <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                  Armazenamento Local (HD / SSD — Sem Limite de 5 MB)
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    storageMetrics.isCritical
                      ? 'bg-red-100 text-red-800'
                      : storageMetrics.isNearLimit
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {storageMetrics.usedMB} MB usados
                  {storageMetrics.freeGB !== null
                    ? ` · ${storageMetrics.freeGB} GB livres no disco`
                    : ' · Capacidade do HD/SSD'}
                </span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    storageMetrics.isCritical
                      ? 'bg-red-600'
                      : storageMetrics.isNearLimit
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.max(2, Math.min(100, storageMetrics.percentageUsed))}%` }}
                />
              </div>
              <div className="flex justify-between items-center mt-1.5 text-[10px] text-slate-500 gap-2 flex-wrap">
                <span>
                  {storageMetrics.keyBreakdown.length} módulos ativos ·{' '}
                  {storageMetrics.storageBackend === 'electron-disk'
                    ? 'Disco Nativo (HD/SSD)'
                    : 'IndexedDB (HD/SSD)'}{' '}
                  ·{' '}
                  {lastBackupAt
                    ? `Último backup: ${new Date(lastBackupAt).toLocaleDateString('pt-BR')}`
                    : 'Nenhum backup exportado ainda'}
                </span>
                <button
                  type="button"
                  onClick={refreshDiskMetrics}
                  className="hover:text-slate-800 font-semibold underline"
                >
                  Atualizar medição
                </button>
              </div>
              {storageMetrics.dataPath && (
                <div className="mt-1 text-[10px] font-mono text-slate-400 truncate" title={storageMetrics.dataPath}>
                  Diretório: {storageMetrics.dataPath}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-600 font-semibold text-xs hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg font-bold text-xs transition shadow-md flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>Salvar Alterações</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
