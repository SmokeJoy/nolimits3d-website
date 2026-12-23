const ID_1 = '00000000-0000-4000-8000-000000000001';
const ID_2 = '00000000-0000-4000-8000-000000000002';
const ID_3 = '00000000-0000-4000-8000-000000000003';
const ID_4 = '00000000-0000-4000-8000-000000000004';
const ID_5 = '00000000-0000-4000-8000-000000000005';
const ID_6 = '00000000-0000-4000-8000-000000000006';
const REQUEST_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MIB = 1024 * 1024;

const baseInput = () => ({
  kind: 'project',
  idempotencyKey: REQUEST_ID.toUpperCase(),
  contact: {
    name: '  Mario Rossi  ',
    email: '  Mario.Rossi@Example.INVALID  ',
  },
  description: '  Supporto  ',
  intendedUse: '  Uso domestico  ',
  consent: { accepted: true, noticeVersion: '  test-notice-v1  ' },
  attachments: [],
});

const baseData = {
  kind: 'project',
  idempotencyKey: REQUEST_ID,
  contact: { name: 'Mario Rossi', email: 'Mario.Rossi@example.invalid' },
  description: 'Supporto',
  intendedUse: 'Uso domestico',
  consent: { accepted: true, noticeVersion: 'test-notice-v1' },
  attachments: [],
};

const attachment = (id: string, filename: string, declaredMime: string, sizeBytes: number) => ({
  id,
  filename,
  declaredMime,
  sizeBytes,
});

const issue = (path: string, code: string) => ({ path, code });
const sensitive = (
  name: string,
  input: unknown,
  issues: unknown,
  forbidden: readonly string[],
) => ({
  name,
  input,
  expected: { ok: false, issues },
  forbidden,
});
const valid = (name: string, input: unknown, data: unknown) => ({
  name,
  input,
  expected: { ok: true, data },
});
const invalid = (name: string, input: unknown, issues: unknown) => ({
  name,
  input,
  expected: { ok: false, issues },
});

const fullAttachmentsInput = [
  attachment(ID_1.toUpperCase(), 'part.STL', ' MODEL/STL ', 8 * MIB),
  attachment(ID_2, 'drawing.step', '', 8 * MIB),
  attachment(ID_3, 'housing.stp', 'application/octet-stream', 8 * MIB),
  attachment(ID_4, 'brief.pdf', ' APPLICATION/PDF ', 8 * MIB),
  attachment(ID_5, 'photo.png', 'image/png', 8 * MIB),
];
const fullAttachmentsData = [
  attachment(ID_1, 'part.STL', 'model/stl', 8 * MIB),
  attachment(ID_2, 'drawing.step', '', 8 * MIB),
  attachment(ID_3, 'housing.stp', 'application/octet-stream', 8 * MIB),
  attachment(ID_4, 'brief.pdf', 'application/pdf', 8 * MIB),
  attachment(ID_5, 'photo.png', 'image/png', 8 * MIB),
];

const fullInput = {
  ...baseInput(),
  kind: 'print_quote',
  contact: { ...baseInput().contact, phone: '  +39 333 000 0000  ' },
  quantity: 100000,
  neededBy: '2024-02-29',
  materialPreference: '  Preferenza del richiedente  ',
  attachments: fullAttachmentsInput,
};
const fullData = {
  ...baseData,
  kind: 'print_quote',
  contact: { ...baseData.contact, phone: '+39 333 000 0000' },
  quantity: 100000,
  neededBy: '2024-02-29',
  materialPreference: 'Preferenza del richiedente',
  attachments: fullAttachmentsData,
};

const exactBoundaryInput = {
  ...baseInput(),
  contact: {
    name: 'a'.repeat(120),
    email: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`,
    phone: '7'.repeat(40),
  },
  description: 'd'.repeat(6000),
  intendedUse: 'u'.repeat(2000),
  materialPreference: 'm'.repeat(200),
  consent: { accepted: true, noticeVersion: 'n'.repeat(80) },
  attachments: [
    attachment(ID_1, `${'f'.repeat(251)}.stl`, 'model/stl', 10 * MIB),
    attachment(ID_2, 'b.jpg', 'image/jpeg', 1),
    attachment(ID_3, 'c.jpeg', 'image/jpeg', 1),
    attachment(ID_4, 'd.webp', 'image/webp', 1),
    attachment(ID_5, 'e.stp', 'application/step', 1),
  ],
};
const exactBoundaryData = {
  ...baseData,
  contact: {
    name: 'a'.repeat(120),
    email: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`,
    phone: '7'.repeat(40),
  },
  description: 'd'.repeat(6000),
  intendedUse: 'u'.repeat(2000),
  materialPreference: 'm'.repeat(200),
  consent: { accepted: true, noticeVersion: 'n'.repeat(80) },
  attachments: [
    attachment(ID_1, `${'f'.repeat(251)}.stl`, 'model/stl', 10 * MIB),
    attachment(ID_2, 'b.jpg', 'image/jpeg', 1),
    attachment(ID_3, 'c.jpeg', 'image/jpeg', 1),
    attachment(ID_4, 'd.webp', 'image/webp', 1),
    attachment(ID_5, 'e.stp', 'application/step', 1),
  ],
};

const nfcInput = {
  ...baseInput(),
  attachments: [attachment(ID_1, 'Cafe\u0301.stl', 'application/sla', 1)],
};
const nfcData = {
  ...baseData,
  attachments: [attachment(ID_1, 'Café.stl', 'application/sla', 1)],
};

export const PROJECT_REQUEST_CONTRACT_TEST_VECTORS = {
  validation: [
    valid('minimal project with normalization and absent optionals', baseInput(), baseData),
    valid('full print quote, all optionals and exact 40 MiB total', fullInput, fullData),
    valid(
      'all string, file-count and single-file boundaries',
      exactBoundaryInput,
      exactBoundaryData,
    ),
    valid('NFC filename and alternate STL MIME', nfcInput, nfcData),
    invalid('null root', null, [issue('$', 'INVALID_TYPE')]),
    invalid('array root', [], [issue('$', 'INVALID_TYPE')]),
    invalid('unknown root key', { ...baseInput(), extra: true }, [issue('$', 'UNKNOWN_KEY')]),
    invalid(
      'prototype-pollution root key',
      { ...baseInput(), ...JSON.parse('{"__proto__":{"polluted":true}}') },
      [issue('$', 'FORBIDDEN_KEY')],
    ),
    invalid(
      'unknown contact key',
      { ...baseInput(), contact: { ...baseInput().contact, nickname: 'x' } },
      [issue('$.contact', 'UNKNOWN_KEY')],
    ),
    invalid('null contact', { ...baseInput(), contact: null }, [
      issue('$.contact', 'INVALID_TYPE'),
    ]),
    invalid('array contact', { ...baseInput(), contact: [] }, [issue('$.contact', 'INVALID_TYPE')]),
    invalid('invalid kind', { ...baseInput(), kind: 'order' }, [issue('$.kind', 'INVALID_KIND')]),
    invalid(
      'non-v4 idempotency key',
      { ...baseInput(), idempotencyKey: 'aaaaaaaa-aaaa-1aaa-8aaa-aaaaaaaaaaaa' },
      [issue('$.idempotencyKey', 'INVALID_IDEMPOTENCY_KEY')],
    ),
    invalid('blank name', { ...baseInput(), contact: { ...baseInput().contact, name: '   ' } }, [
      issue('$.contact.name', 'INVALID_NAME'),
    ]),
    invalid(
      'overlong name',
      { ...baseInput(), contact: { ...baseInput().contact, name: 'a'.repeat(121) } },
      [issue('$.contact.name', 'INVALID_NAME')],
    ),
    invalid(
      'invalid email',
      { ...baseInput(), contact: { ...baseInput().contact, email: 'a..b@example.invalid' } },
      [issue('$.contact.email', 'INVALID_EMAIL')],
    ),
    invalid(
      'overlong email local part',
      {
        ...baseInput(),
        contact: { ...baseInput().contact, email: `${'a'.repeat(65)}@example.invalid` },
      },
      [issue('$.contact.email', 'INVALID_EMAIL')],
    ),
    invalid(
      'blank optional phone',
      { ...baseInput(), contact: { ...baseInput().contact, phone: ' ' } },
      [issue('$.contact.phone', 'INVALID_PHONE')],
    ),
    invalid(
      'overlong phone',
      { ...baseInput(), contact: { ...baseInput().contact, phone: '7'.repeat(41) } },
      [issue('$.contact.phone', 'INVALID_PHONE')],
    ),
    invalid('blank description', { ...baseInput(), description: ' ' }, [
      issue('$.description', 'INVALID_DESCRIPTION'),
    ]),
    invalid('overlong description', { ...baseInput(), description: 'd'.repeat(6001) }, [
      issue('$.description', 'INVALID_DESCRIPTION'),
    ]),
    invalid('blank intended use', { ...baseInput(), intendedUse: '' }, [
      issue('$.intendedUse', 'INVALID_INTENDED_USE'),
    ]),
    invalid('overlong intended use', { ...baseInput(), intendedUse: 'u'.repeat(2001) }, [
      issue('$.intendedUse', 'INVALID_INTENDED_USE'),
    ]),
    invalid('string quantity is not coerced', { ...baseInput(), quantity: '2' }, [
      issue('$.quantity', 'INVALID_QUANTITY'),
    ]),
    invalid('zero quantity', { ...baseInput(), quantity: 0 }, [
      issue('$.quantity', 'INVALID_QUANTITY'),
    ]),
    invalid('float quantity', { ...baseInput(), quantity: 1.5 }, [
      issue('$.quantity', 'INVALID_QUANTITY'),
    ]),
    invalid('NaN quantity', { ...baseInput(), quantity: Number.NaN }, [
      issue('$.quantity', 'INVALID_QUANTITY'),
    ]),
    invalid('infinite quantity', { ...baseInput(), quantity: Number.POSITIVE_INFINITY }, [
      issue('$.quantity', 'INVALID_QUANTITY'),
    ]),
    invalid('quantity above technical bound', { ...baseInput(), quantity: 100001 }, [
      issue('$.quantity', 'INVALID_QUANTITY'),
    ]),
    invalid('date with non-padded month', { ...baseInput(), neededBy: '2024-2-29' }, [
      issue('$.neededBy', 'INVALID_NEEDED_BY'),
    ]),
    invalid('non-leap February 29', { ...baseInput(), neededBy: '2023-02-29' }, [
      issue('$.neededBy', 'INVALID_NEEDED_BY'),
    ]),
    invalid('impossible April date', { ...baseInput(), neededBy: '2024-04-31' }, [
      issue('$.neededBy', 'INVALID_NEEDED_BY'),
    ]),
    invalid('month outside calendar', { ...baseInput(), neededBy: '2024-13-01' }, [
      issue('$.neededBy', 'INVALID_NEEDED_BY'),
    ]),
    invalid('blank material preference', { ...baseInput(), materialPreference: ' ' }, [
      issue('$.materialPreference', 'INVALID_MATERIAL_PREFERENCE'),
    ]),
    invalid(
      'overlong material preference',
      { ...baseInput(), materialPreference: 'm'.repeat(201) },
      [issue('$.materialPreference', 'INVALID_MATERIAL_PREFERENCE')],
    ),
    invalid(
      'false consent',
      { ...baseInput(), consent: { ...baseInput().consent, accepted: false } },
      [issue('$.consent.accepted', 'CONSENT_REQUIRED')],
    ),
    invalid(
      'non-boolean consent',
      { ...baseInput(), consent: { ...baseInput().consent, accepted: 'true' } },
      [issue('$.consent.accepted', 'CONSENT_REQUIRED')],
    ),
    invalid(
      'blank notice version',
      { ...baseInput(), consent: { ...baseInput().consent, noticeVersion: ' ' } },
      [issue('$.consent.noticeVersion', 'INVALID_NOTICE_VERSION')],
    ),
    invalid(
      'unknown consent key',
      { ...baseInput(), consent: { ...baseInput().consent, approved: true } },
      [issue('$.consent', 'UNKNOWN_KEY')],
    ),
    invalid('null consent', { ...baseInput(), consent: null }, [
      issue('$.consent', 'INVALID_TYPE'),
    ]),
    invalid(
      'missing consent',
      (() => {
        const input = baseInput() as Record<string, unknown>;
        delete input['consent'];
        return input;
      })(),
      [issue('$.consent', 'INVALID_TYPE')],
    ),
    invalid(
      'missing accepted consent flag',
      { ...baseInput(), consent: { noticeVersion: 'test-notice-v1' } },
      [issue('$.consent.accepted', 'CONSENT_REQUIRED')],
    ),
    invalid(
      'missing attachments',
      (() => {
        const input = baseInput() as Record<string, unknown>;
        delete input['attachments'];
        return input;
      })(),
      [issue('$.attachments', 'INVALID_ATTACHMENTS')],
    ),
    invalid('attachments is not an array', { ...baseInput(), attachments: {} }, [
      issue('$.attachments', 'INVALID_ATTACHMENTS'),
    ]),
    invalid(
      'too many attachments',
      {
        ...baseInput(),
        attachments: [
          attachment(ID_1, '1.stl', 'model/stl', 1),
          attachment(ID_2, '2.stl', 'model/stl', 1),
          attachment(ID_3, '3.stl', 'model/stl', 1),
          attachment(ID_4, '4.stl', 'model/stl', 1),
          attachment(ID_5, '5.stl', 'model/stl', 1),
          attachment(ID_6, '6.stl', 'model/stl', 1),
        ],
      },
      [issue('$.attachments', 'TOO_MANY_ATTACHMENTS')],
    ),
    invalid(
      'invalid attachment UUID',
      { ...baseInput(), attachments: [attachment('not-a-uuid', 'a.stl', 'model/stl', 1)] },
      [issue('$.attachments[0].id', 'INVALID_ATTACHMENT_ID')],
    ),
    invalid(
      'duplicate normalized attachment IDs',
      {
        ...baseInput(),
        attachments: [
          attachment(ID_1.toLowerCase(), 'a.stl', 'model/stl', 1),
          attachment(ID_1.toUpperCase(), 'b.stl', 'model/stl', 1),
        ],
      },
      [issue('$.attachments[1].id', 'DUPLICATE_ATTACHMENT_ID')],
    ),
    invalid(
      'unknown attachment key',
      {
        ...baseInput(),
        attachments: [{ ...attachment(ID_1, 'a.stl', 'model/stl', 1), safe: true }],
      },
      [issue('$.attachments[0]', 'UNKNOWN_KEY')],
    ),
    invalid(
      'constructor attachment key',
      {
        ...baseInput(),
        attachments: [{ ...attachment(ID_1, 'a.stl', 'model/stl', 1), constructor: 'x' }],
      },
      [issue('$.attachments[0]', 'FORBIDDEN_KEY')],
    ),
    invalid(
      'inherited constructor extension',
      { ...baseInput(), attachments: [attachment(ID_1, 'part.constructor', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'UNSUPPORTED_EXTENSION')],
    ),
    invalid(
      'inherited prototype extension',
      { ...baseInput(), attachments: [attachment(ID_1, 'part.__proto__', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'UNSUPPORTED_EXTENSION')],
    ),
    sensitive(
      'sensitive unknown keys at every object level',
      {
        ...baseInput(),
        'private@example.invalid': 'root-private-value',
        contact: {
          ...baseInput().contact,
          'private@example.invalid': 'contact-private-value',
        },
        consent: {
          ...baseInput().consent,
          'private@example.invalid': 'consent-private-value',
        },
        attachments: [
          {
            ...attachment(ID_1, 'a.stl', 'model/stl', 1),
            'private@example.invalid': 'attachment-private-value',
          },
        ],
      },
      [
        issue('$', 'UNKNOWN_KEY'),
        issue('$.contact', 'UNKNOWN_KEY'),
        issue('$.consent', 'UNKNOWN_KEY'),
        issue('$.attachments[0]', 'UNKNOWN_KEY'),
      ],
      [
        'private@example.invalid',
        'root-private-value',
        'contact-private-value',
        'consent-private-value',
        'attachment-private-value',
      ],
    ),
    invalid(
      'slash in filename',
      { ...baseInput(), attachments: [attachment(ID_1, 'dir/a.stl', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'INVALID_FILENAME')],
    ),
    invalid(
      'backslash in filename',
      { ...baseInput(), attachments: [attachment(ID_1, 'dir\\a.stl', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'INVALID_FILENAME')],
    ),
    invalid(
      'colon in filename',
      { ...baseInput(), attachments: [attachment(ID_1, 'c:a.stl', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'INVALID_FILENAME')],
    ),
    invalid(
      'NUL in filename',
      { ...baseInput(), attachments: [attachment(ID_1, 'a\u0000.stl', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'INVALID_FILENAME')],
    ),
    invalid(
      'bidi control in filename',
      { ...baseInput(), attachments: [attachment(ID_1, 'a\u202E.stl', 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'INVALID_FILENAME')],
    ),
    invalid(
      'overlong filename',
      { ...baseInput(), attachments: [attachment(ID_1, `${'f'.repeat(252)}.stl`, 'model/stl', 1)] },
      [issue('$.attachments[0].filename', 'INVALID_FILENAME')],
    ),
    invalid(
      'unsupported archive and source formats',
      {
        ...baseInput(),
        attachments: [
          attachment(ID_1, 'a.zip', 'application/zip', 1),
          attachment(ID_2, 'b.3mf', 'model/3mf', 1),
          attachment(ID_3, 'c.svg', 'image/svg+xml', 1),
          attachment(ID_4, 'd.gcode', 'application/octet-stream', 1),
        ],
      },
      [
        issue('$.attachments[0].filename', 'UNSUPPORTED_EXTENSION'),
        issue('$.attachments[1].filename', 'UNSUPPORTED_EXTENSION'),
        issue('$.attachments[2].filename', 'UNSUPPORTED_EXTENSION'),
        issue('$.attachments[3].filename', 'UNSUPPORTED_EXTENSION'),
      ],
    ),
    invalid(
      'PDF MIME mismatch',
      { ...baseInput(), attachments: [attachment(ID_1, 'a.pdf', 'image/png', 1)] },
      [issue('$.attachments[0].declaredMime', 'MIME_EXTENSION_MISMATCH')],
    ),
    invalid(
      'STL MIME mismatch',
      { ...baseInput(), attachments: [attachment(ID_1, 'a.stl', 'application/pdf', 1)] },
      [issue('$.attachments[0].declaredMime', 'MIME_EXTENSION_MISMATCH')],
    ),
    invalid(
      'non-string declared MIME',
      { ...baseInput(), attachments: [attachment(ID_1, 'a.stl', null as unknown as string, 1)] },
      [issue('$.attachments[0].declaredMime', 'INVALID_MIME')],
    ),
    invalid(
      'zero file size',
      { ...baseInput(), attachments: [attachment(ID_1, 'a.stl', 'model/stl', 0)] },
      [issue('$.attachments[0].sizeBytes', 'INVALID_FILE_SIZE')],
    ),
    invalid(
      'fractional file size',
      { ...baseInput(), attachments: [attachment(ID_1, 'a.stl', 'model/stl', 1.5)] },
      [issue('$.attachments[0].sizeBytes', 'INVALID_FILE_SIZE')],
    ),
    invalid(
      'single file above 10 MiB',
      { ...baseInput(), attachments: [attachment(ID_1, 'a.stl', 'model/stl', 10 * MIB + 1)] },
      [issue('$.attachments[0].sizeBytes', 'INVALID_FILE_SIZE')],
    ),
    invalid(
      'non-number file size',
      {
        ...baseInput(),
        attachments: [attachment(ID_1, 'a.stl', 'model/stl', '1' as unknown as number)],
      },
      [issue('$.attachments[0].sizeBytes', 'INVALID_FILE_SIZE')],
    ),
    invalid(
      'total above 40 MiB',
      {
        ...baseInput(),
        attachments: [
          attachment(ID_1, '1.stl', 'model/stl', 9 * MIB),
          attachment(ID_2, '2.stl', 'model/stl', 9 * MIB),
          attachment(ID_3, '3.stl', 'model/stl', 9 * MIB),
          attachment(ID_4, '4.stl', 'model/stl', 9 * MIB),
          attachment(ID_5, '5.stl', 'model/stl', 9 * MIB),
        ],
      },
      [issue('$.attachments', 'TOTAL_SIZE_EXCEEDED')],
    ),
  ],
  canonicalExact: [
    {
      name: 'fixed key order and absent optional fields',
      input: baseInput(),
      expected:
        '{"kind":"project","idempotencyKey":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","contact":{"name":"Mario Rossi","email":"Mario.Rossi@example.invalid"},"description":"Supporto","intendedUse":"Uso domestico","consent":{"accepted":true,"noticeVersion":"test-notice-v1"},"attachments":[]}',
    },
  ],
  canonicalEquivalence: [
    {
      name: 'semantic equivalence across key ordering and normalization',
      first: baseInput(),
      second: {
        attachments: [],
        consent: { noticeVersion: 'test-notice-v1', accepted: true },
        intendedUse: 'Uso domestico',
        description: 'Supporto',
        contact: { email: 'Mario.Rossi@example.invalid', name: 'Mario Rossi' },
        idempotencyKey: REQUEST_ID,
        kind: 'project',
      },
      equivalent: true,
    },
    {
      name: 'semantic difference changes canonical JSON',
      first: baseInput(),
      second: { ...baseInput(), description: 'Altro supporto' },
      equivalent: false,
    },
  ],
} as const;
