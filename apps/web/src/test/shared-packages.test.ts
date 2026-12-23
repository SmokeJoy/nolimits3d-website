import { describe, expect, it } from 'vitest';

import * as apiContracts from '@atlas/api-contracts';
import * as config from '@atlas/config';
import * as domain from '@atlas/domain';
import * as ui from '@atlas/ui';

describe('Shared workspace packages (M001-B / M001-C)', () => {
  it('resolves @atlas/ui', () => {
    expect(ui).toBeDefined();
    expect(typeof ui).toBe('object');
  });

  it('resolves @atlas/domain', () => {
    expect(domain).toBeDefined();
    expect(typeof domain).toBe('object');
  });

  it('resolves @atlas/api-contracts', () => {
    expect(apiContracts).toBeDefined();
    expect(typeof apiContracts).toBe('object');
  });

  it('resolves @atlas/config', () => {
    expect(config).toBeDefined();
    expect(typeof config).toBe('object');
  });

  it('limits @atlas/domain to the approved WPR-M2 client-data contract export allowlist (scope guard)', () => {
    expect(Object.keys(domain).sort()).toEqual([
      'CLIENT_DATA_STATUS',
      'CLIENT_DATA_STATUS_VALUES',
      'GOVERNED_CLIENT_DATA_FIELDS',
      'isProductionReadyClientData',
      'validateClientDataManifest',
    ]);
  });

  it('limits @atlas/api-contracts to the approved WPR-M2 data API contract export allowlist (scope guard)', () => {
    expect(Object.keys(apiContracts).sort()).toEqual([
      'CLIENT_DATA_API_OPERATIONS',
      'CLIENT_DATA_API_OPERATION_VALUES',
      'CLIENT_DATA_CAPABILITY',
      'CLIENT_DATA_CAPABILITY_VALUES',
      'validateClientDataCommand',
    ]);
  });

  it('keeps the not-yet-started scaffolds empty of business exports (scope guard)', () => {
    for (const moduleNamespace of [config] as Record<string, unknown>[]) {
      expect(Object.keys(moduleNamespace)).toHaveLength(0);
    }
  });

  it('limits @atlas/ui to the approved M-002 Wave C1+C2 primitive surface (scope guard)', () => {
    // Widening this list requires an approved Task Packet deliverable, not a local decision.
    // Widened for TSK-M002-CLAUDE-C2 (Input, FormField, Select, Dialog, Tabs, Toast),
    // approved by PA-AR-M002-015. atlas-frontend stopped at this file per its Forbidden
    // Files and documented the exact widening in
    // Project_Atlas_Team_Workspace/05_Evidence/M002/wave-c2/EV-C2-04-known-issue-apps-web-scope-guard.md.
    expect(Object.keys(ui).sort()).toEqual([
      'Badge',
      'Button',
      'Card',
      'CardContent',
      'CardDescription',
      'CardFooter',
      'CardHeader',
      'CardTitle',
      'Dialog',
      'DialogClose',
      'DialogContent',
      'DialogTrigger',
      'FormField',
      'Input',
      'Select',
      'Skeleton',
      'StatusIndicator',
      'Tabs',
      'TabsList',
      'TabsPanel',
      'TabsTab',
      'Textarea',
      'Toaster',
      'toast',
    ]);
  });
});
