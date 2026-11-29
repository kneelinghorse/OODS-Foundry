import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAllTraits, loadTrait } from '../../src/objects/trait-loader.js';

describe('Trait definitions describe the work the product owns', () => {
  it('does not return the corrected enforcement claims and stale metadata in the live registry', () => {
    const traits = loadAllTraits();
    expect(traits.size).toBe(56);
    for (const [name, definition] of traits) {
      expect(JSON.stringify(definition), name).not.toMatch(
        /WCAG compliance is enforced|WCAG-compliant|Compliance-grade|Role-based access control|background process purges|is computed on plan|composedBy/i,
      );
    }
  });

  it.each(Object.entries({
    Addressable: ['allowDynamicRoles'],
    Authable: ['hierarchyDepthLimit', 'defaultRoleId'],
    Classifiable: ['hierarchy_storage_model', 'tag_policy', 'max_tags', 'require_primary_category'],
    Communicable: ['channelTypes', 'supportConversations'],
    Preferenceable: ['allowUnknownNamespaces', 'registryNamespace'],
    Billable: ['supportProration', 'prorationBehavior', 'paymentTiming', 'cycleAnchorDay'],
    Archivable: ['gracePeriodDays', 'softDeleteDuration', 'restoreWindowDays', 'allowPartialRestore', 'retainHistory'],
    Auditable: ['requireTransitionReason', 'trackActorId'],
    Colorized: ['contrastLevel', 'colorMode', 'fallbackTone'],
    Statusable: ['toneAliases', 'defaultTone'],
    Supersedable: ['supersededLabel'],
    Ownerable: ['allowTransfer'],
    Cancellable: ['allowCancellationAfterStart', 'cancellationWindowHours'],
  }))('%s keeps the parameters and describes their scope in the schema and runtime', (name, parameters) => {
    const path = new URL(`../../../../schemas/traits/${name.toLowerCase()}.parameters.schema.json`, import.meta.url);
    const { properties } = JSON.parse(readFileSync(path, 'utf8')) as { properties: Record<string, { description: string }> };
    const trait = loadTrait(name);
    for (const parameter of parameters) {
      const description = trait.parameters?.find(entry => entry.name === parameter)?.description;
      expect(description, parameter).toContain('OODS Foundry keeps the setting');
      expect(properties[parameter].description, parameter).toBe(description);
    }
  });

  it('still accepts both previously declared contrast settings', () => {
    expect(loadTrait('Colorized').parameters?.find(entry => entry.name === 'contrastLevel')?.validation?.enum)
      .toEqual(['AA', 'AAA']);
  });
});
