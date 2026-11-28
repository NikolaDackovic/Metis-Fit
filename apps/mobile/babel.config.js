/* global require, module */
/* eslint-disable @typescript-eslint/no-require-imports -- Babel config is CommonJS */
// Babel for the member app: Expo's preset, plus one size fix.
//
// `import { Activity } from 'lucide-react-native'` pulls the whole icon set (about 1,600 icons)
// into the bundle, because Metro does not drop unused exports. This plugin rewrites each icon
// import to that icon's own file, so only the icons the app uses are shipped.
const fs = require('fs');
const path = require('path');

const LUCIDE = 'lucide-react-native';
let iconFiles = null;

/** Export name (Activity, ActivityIcon, LucideActivity, aliases) -> icon file, from the barrel. */
function lucideIconFiles() {
  if (iconFiles) return iconFiles;
  iconFiles = new Map();
  const dir = path.dirname(require.resolve(`${LUCIDE}/package.json`));
  const barrel = fs.readFileSync(path.join(dir, 'dist/esm/lucide-react-native.js'), 'utf8');
  for (const m of barrel.matchAll(/export \{([^}]+)\} from '\.\/icons\/([a-z0-9-]+)\.js';/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().match(/^default as (\w+)$/)?.[1];
      if (name) iconFiles.set(name, `${LUCIDE}/dist/esm/icons/${m[2]}.js`);
    }
  }
  return iconFiles;
}

function lucidePerIcon({ types: t }) {
  return {
    name: 'lucide-per-icon',
    visitor: {
      ImportDeclaration(p) {
        const node = p.node;
        if (node.source.value !== LUCIDE || node.importKind === 'type') return;
        const files = lucideIconFiles();
        const direct = [];
        const keep = [];
        for (const s of node.specifiers) {
          const name = t.isImportSpecifier(s) && s.importKind !== 'type' ? s.imported.name : null;
          const file = name ? files.get(name) : null;
          if (file) {
            direct.push(
              t.importDeclaration(
                [t.importDefaultSpecifier(t.identifier(s.local.name))],
                t.stringLiteral(file),
              ),
            );
          } else keep.push(s);
        }
        if (direct.length === 0) return;
        if (keep.length > 0) {
          const rest = t.importDeclaration(keep, t.stringLiteral(LUCIDE));
          // Only types left: keep them type-only so the barrel is never loaded at runtime.
          if (keep.every((s) => s.importKind === 'type')) rest.importKind = 'type';
          direct.push(rest);
        }
        p.replaceWithMultiple(direct);
      },
    },
  };
}

module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'], plugins: [lucidePerIcon] };
};
