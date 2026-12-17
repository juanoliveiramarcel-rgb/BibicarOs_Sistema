import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import viteConfigExport from '../vite.config';

const ROOT = path.resolve(process.cwd());
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 24, `Arquivo PNG muito pequeno: ${filePath}`);
  assert.equal(
    buf.subarray(0, 8).equals(PNG_SIGNATURE),
    true,
    `Assinatura PNG inválida em: ${filePath}`
  );
  assert.equal(
    buf.subarray(12, 16).toString('ascii'),
    'IHDR',
    `Chunk IHDR ausente em: ${filePath}`
  );

  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

interface ManifestIconEntry {
  src: string;
  sizes: string;
  type?: string;
  purpose?: string;
}

function getVitePwaManifestIcons(): ManifestIconEntry[] {
  const resolvedConfig =
    typeof viteConfigExport === 'function'
      ? (viteConfigExport as (env: { mode: string; command: string }) => { plugins?: unknown[] })({
          mode: 'production',
          command: 'build',
        })
      : (viteConfigExport as { plugins?: unknown[] });

  const plugins = (resolvedConfig.plugins || []).flat();
  for (const plugin of plugins) {
    if (
      plugin &&
      typeof plugin === 'object' &&
      'name' in plugin &&
      (plugin as { name?: string }).name === 'vite-plugin-pwa' &&
      'api' in plugin
    ) {
      // vite-plugin-pwa v2 expõe manifest via vite.config.ts diretamente ou via options;
      // se não houver api.options, faz fallback inspecionando objeto de configuração.
    }
  }

  // Fallback estrutural lendo o bloco manifest literal caso o plugin encapsule options internamente
  const viteConfigSrc = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
  const iconsMatch = viteConfigSrc.match(/icons:\s*(\[[\s\S]*?\n\s*\])/);
  assert.ok(iconsMatch, 'vite.config.ts deve declarar manifest.icons');
  const parsedIcons = Function(`"use strict"; return (${iconsMatch[1]});`)() as ManifestIconEntry[];
  assert.ok(Array.isArray(parsedIcons) && parsedIcons.length > 0, 'manifest.icons não pode estar vazio');
  return parsedIcons;
}

describe('iconAssets (ícones quadrados PWA e Electron)', () => {
  it('não referencia arquivo inexistente icon.svg em index.html, vite.config.ts ou package.json', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const viteConfig = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    const packageJsonRaw = fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8');
    const electronMain = fs.readFileSync(path.join(ROOT, 'electron-main.js'), 'utf8');

    assert.equal(indexHtml.includes('icon.svg'), false, 'index.html não deve referenciar icon.svg ausente');
    assert.equal(viteConfig.includes('icon.svg'), false, 'vite.config.ts não deve referenciar icon.svg ausente');
    assert.equal(packageJsonRaw.includes('icon.svg'), false, 'package.json não deve referenciar icon.svg ausente');
    assert.equal(electronMain.includes('icon.svg'), false, 'electron-main.js não deve referenciar icon.svg ausente');
  });

  it('valida no cabeçalho binário PNG que todos os ícones do manifesto PWA existem, são quadrados e batem com sizes', () => {
    const icons = getVitePwaManifestIcons();
    const declaredSizes = new Set<string>();

    for (const icon of icons) {
      assert.equal(icon.type, 'image/png', `Ícone ${icon.src} deve declarar type image/png`);
      assert.notEqual(
        icon.purpose,
        'any maskable',
        `Ícone ${icon.src} deve separar purpose "any" de "maskable"`
      );

      const relPath = icon.src.replace(/^\.?\//, '');
      const fullPath = path.join(ROOT, 'public', relPath);
      assert.equal(fs.existsSync(fullPath), true, `Arquivo ${fullPath} deve existir`);

      const match = icon.sizes.match(/^(\d+)x(\d+)$/);
      assert.ok(match, `Formato de sizes inválido (${icon.sizes}) para ${icon.src}`);
      const expectedW = Number(match[1]);
      const expectedH = Number(match[2]);
      assert.equal(expectedW, expectedH, `Tamanho declarado em ${icon.src} deve ser quadrado (${icon.sizes})`);

      const realDims = readPngDimensions(fullPath);
      assert.equal(
        realDims.width,
        realDims.height,
        `Arquivo PNG real ${relPath} deve ser quadrado (encontrado ${realDims.width}x${realDims.height})`
      );
      assert.equal(
        realDims.width,
        expectedW,
        `Largura real de ${relPath} (${realDims.width}) difere da declarada (${expectedW})`
      );
      assert.equal(
        realDims.height,
        expectedH,
        `Altura real de ${relPath} (${realDims.height}) difere da declarada (${expectedH})`
      );

      declaredSizes.add(icon.sizes);
    }

    assert.ok(declaredSizes.has('192x192'), 'Manifesto PWA deve incluir ícone quadrado 192x192');
    assert.ok(declaredSizes.has('512x512'), 'Manifesto PWA deve incluir ícone quadrado 512x512');
  });

  it('garante que os links de ícone do index.html e os ícones do Electron existem e têm dimensões quadradas reais', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const linkMatches = Array.from(
      indexHtml.matchAll(/<link\s+[^>]*rel="(?:icon|apple-touch-icon)"[^>]*>/gi)
    );
    assert.ok(linkMatches.length >= 2, 'index.html deve declarar icon e apple-touch-icon');

    for (const [tag] of linkMatches) {
      const hrefMatch = tag.match(/href="([^"]+)"/i);
      const sizesMatch = tag.match(/sizes="(\d+)x(\d+)"/i);
      assert.ok(hrefMatch, `Link sem href: ${tag}`);
      assert.ok(sizesMatch, `Link de ícone deve declarar sizes quadrado: ${tag}`);

      const relPath = hrefMatch[1].replace(/^\.?\//, '');
      const fullPath = path.join(ROOT, 'public', relPath);
      assert.equal(fs.existsSync(fullPath), true, `Ícone HTML ausente: ${fullPath}`);

      const realDims = readPngDimensions(fullPath);
      assert.equal(realDims.width, realDims.height, `${relPath} deve ser quadrado`);
      assert.equal(realDims.width, Number(sizesMatch[1]), `Largura de ${relPath} deve bater com sizes`);
      assert.equal(realDims.height, Number(sizesMatch[2]), `Altura de ${relPath} deve bater com sizes`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      build?: {
        files?: string[];
        win?: { icon?: string };
        linux?: { icon?: string };
      };
    };

    for (const fileEntry of pkg.build?.files ?? []) {
      if (fileEntry.startsWith('public/')) {
        assert.equal(
          fs.existsSync(path.join(ROOT, fileEntry)),
          true,
          `Arquivo listado em build.files (${fileEntry}) deve existir`
        );
      }
    }

    for (const targetIcon of [pkg.build?.win?.icon, pkg.build?.linux?.icon]) {
      assert.ok(targetIcon, 'Ícone Electron deve estar configurado');
      const fullIconPath = path.join(ROOT, targetIcon);
      assert.equal(fs.existsSync(fullIconPath), true, `Ícone Electron (${targetIcon}) deve existir`);
      const dims = readPngDimensions(fullIconPath);
      assert.equal(dims.width, dims.height, `Ícone Electron (${targetIcon}) deve ser quadrado`);
      assert.ok(dims.width >= 512, `Ícone Electron (${targetIcon}) deve ter >= 512px`);
    }
  });
});
