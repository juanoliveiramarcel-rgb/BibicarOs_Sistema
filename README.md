# Bibicar OS — Gestão de Oficina Mecânica

![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline--first-5A0FC8)

Sistema offline-first para gestão de oficinas mecânicas desenvolvido com **React 19**, **TypeScript**, **Vite**, **Tailwind CSS** e **Electron**. Opera localmente no navegador (PWA com IndexedDB) ou como aplicativo desktop nativo (Windows e Linux) com armazenamento em disco.

> **Sem chaves de API externas:** o Bibicar OS não utiliza `GEMINI_API_KEY` nem depende de backend em nuvem para funcionar. Consulte `.env.example` para referência das variáveis de desenvolvimento.

---

## Screenshots

> Adicione suas imagens em `docs/screenshots/` com os nomes abaixo (ou ajuste os caminhos).

| Ordens de serviço | Quadro Kanban |
| :---: | :---: |
| ![Ordens de serviço](docs/screenshots/ordens-de-servico.png) | ![Kanban](docs/screenshots/kanban.png) |

| Vistoria veicular | Financeiro |
| :---: | :---: |
| ![Vistoria](docs/screenshots/vistoria.png) | ![Financeiro](docs/screenshots/financeiro.png) |


---

## Principais Recursos

- **Ordens de Serviço e Orçamentos:** cadastro completo, status, quadro Kanban, histórico por veículo/placa e impressão/exportação em PDF (A4).
- **Vistoria Veicular:** checklist de itens, nível de combustível, marcação visual de avarias e ficha de vistoria em branco.
- **Clientes, Frotas e Importação:** diretório de clientes com importação/exportação em planilhas Excel (`.xlsx`) e CSV com histórico de OS.
- **Estoque, Catálogo Rápido e Comissões:** controle de peças com estoque mínimo, catálogo rápido de serviços/peças e cálculo de comissões por mecânico.
- **Financeiro:** fluxo de caixa diário e contas a pagar/receber.
- **Backup e Persistência Offline:** gravação em disco nativo no Electron (`userData/bibicar-data`) e IndexedDB no navegador, com exportação e restauração atômica via arquivos `.json`.

---

## Segurança e Privacidade

- **Desktop (Electron):** os dados são gravados cifrados (`.enc`) com o cofre do sistema operacional (Keychain, DPAPI ou libsecret). Arquivos antigos em texto puro são convertidos automaticamente na primeira execução. Em sistemas sem cofre ativo (por exemplo, Linux sem keyring), o app grava sem cifra e avisa em **Sobre**.
- **Navegador (PWA):** senha de acesso **opcional** (mínimo de 6 caracteres). Quando ativa, os dados do IndexedDB são cifrados com AES-256-GCM e a chave vem da senha por PBKDF2 (310 mil iterações). O app pede a senha ao abrir e bloqueia após o tempo configurado sem uso (padrão de 15 minutos).
- **Backups (.json):** toda exportação pede uma senha (mínimo de 8 caracteres) e gera um arquivo cifrado. Backups sem senha só são criados se o usuário escolher explicitamente. Backups antigos em texto puro continuam sendo importados.
- **Atenção:** esquecer a senha de acesso do navegador apaga os dados desse navegador. Esquecer a senha de um backup impede a sua abertura. Mantenha uma cópia da senha em local seguro.
- **Planilhas:** arquivos `.xlsx` são validados antes da leitura (máximo de 10 MB, 100 MB descompactados e 50 mil linhas), para evitar arquivos maliciosos ("zip bomb").

## Requisitos

- **Node.js** 20+ e **npm**

---

## Instalação

```bash
npm install
```

---

## Execução Web (Navegador / PWA)

- **Ambiente de desenvolvimento** (porta `3000`):
  ```bash
  npm run dev
  ```
- **Build de produção web** (gera a pasta `dist/` com manifesto PWA e Service Worker):
  ```bash
  npm run build
  ```
- **Pré-visualização do build de produção**:
  ```bash
  npm run preview
  ```

---

## Execução e Empacotamento Desktop (Electron)

Os scripts abaixo compilam o frontend (`vite build`) e utilizam o Electron / `electron-builder` configurados no `package.json`:

- **Executar localmente no Electron** (a partir de `dist/`):
  ```bash
  npm run app:dir
  ```
- **Gerar instalador Windows (NSIS)** em `dist-desktop/`:
  ```bash
  npm run dist:win
  ```
- **Gerar pacote Linux (AppImage)** em `dist-desktop/`:
  ```bash
  npm run dist:linux
  ```

> No modo Desktop, os dados são persistidos em arquivos `.json` no diretório `bibicar-data` dentro de `app.getPath('userData')`, usando `public/pwa-512x512.png` (com fallback para `public/icon.png`) como ícone quadrado da aplicação e `pwa-192x192.png` / `pwa-512x512.png` / `pwa-maskable-512x512.png` / `apple-touch-icon.png` no PWA.

---

## Testes e Verificação

- **Executar suíte de testes automatizados:**
  ```bash
  npm test
  ```
- **Verificação de tipos TypeScript:**
  ```bash
  npm run lint
  ```
- **Limpar artefatos de build (`dist/`):**
  ```bash
  npm run clean
  ```

---

## Limitações Fiscais (Sem Emissão de NF-e / NFS-e e Sem Exportação XML)

O Bibicar OS é um sistema de gestão operacional e **não emite documentos fiscais válidos**:

- O aplicativo **não emite NF-e** (peças/mercadorias) **nem NFS-e** (serviços/mão de obra).
- O sistema **não** assina documentos com certificado digital (A1 ou A3) e **não** realiza transmissão, autorização ou cancelamento junto à **SEFAZ** ou prefeituras.
- A geração e exportação de XML de NF-e estão **desativadas**; o aplicativo não gera arquivos fiscais para importação em emissores externos nem promete conformidade com a SEFAZ.
- A tela de conferência da OS apresenta apenas um **resumo interno sem validade fiscal** (valores de peças, serviços, descontos, total geral e dados cadastrais). Caso haja necessidade de documento fiscal oficial, a emissão da NF-e e/ou da NFS-e deve ser realizada por um sistema emissor fiscal apropriado.
- Registros históricos salvos anteriormente em ordens de serviço ou backups permanecem preservados para compatibilidade, sem validade fiscal e sem possibilidade de nova exportação XML.

---

## Licença

Distribuído sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.
