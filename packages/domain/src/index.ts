export {
  CLIENT_DATA_STATUS,
  CLIENT_DATA_STATUS_VALUES,
  GOVERNED_CLIENT_DATA_FIELDS,
  validateClientDataManifest,
  isProductionReadyClientData,
} from './client-data.js';

export type {
  ClientDataStatus,
  GovernedFieldDefinition,
  GovernedFieldId,
  ClientDataFieldInput,
  ClientDataCategoryInput,
  ClientDataManifestInput,
  ValidationIssueSeverity,
  ValidationIssue,
  ValidationResult,
} from './client-data.js';
