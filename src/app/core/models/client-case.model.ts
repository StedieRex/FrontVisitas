export interface ClientCase {
  id: number;
  clientId: number;
  clientName: string;
  clientNumber: string;
  portfolioCode: string;
  officeName: string | null;
  status: string;
  assignedTo: number | null;
  assignedAt: string | null;
}

export interface Office {
  id: number;
  name: string;
}

export interface ImportClientsData {
  imported: number;
  errors: any[];
}

export interface AssignClientsRequest {
  userId: number;
  clientPortfolioIds: number[];
}

export interface AssignClientsData {
  assigned: number;
  clientPortfolioIds: number[];
}

export interface HealthStatus {
  status: string;
}

export interface ClientAddress {
  id: number;
  street: string;
  locality: string | null;
  municipality: string | null;
  state: string | null;
  postalCode: string | null;
}

export interface ClientCaseDetail extends ClientCase {
  address: ClientAddress;
}

export interface Office {
  id: number;
  name: string;
}

export interface ImportClientsData {
  imported: number;
  errors: any[];
}

export interface AssignClientsRequest {
  userId: number;
  clientPortfolioIds: number[];
}

export interface AssignClientsData {
  assigned: number;
  clientPortfolioIds: number[];
}

export interface HealthStatus {
  status: string;
}

export interface CsvImportError {
  line: number;
  column: string;
  reason: string;
}

export interface CsvImportResponse {
  imported: number;
  errors: CsvImportError[];
}

export interface ErrorColorPalette {
  name: string;
  bg: string;
  border: string;
  text: string;
  badgeBg: string;
  badgeText: string;
}

export interface CondensedCsvErrorGroup {
  key: string;
  column: string;
  reason: string;
  lines: number[];
  count: number;
  palette: ErrorColorPalette;
}

export interface CsvVisualRow {
  lineNumber: number; // 2..N (línea 1 = encabezados)
  cells: Record<string, string>;
  errors: Array<CsvImportError & { palette: ErrorColorPalette; groupKey: string }>;
}

export interface Agent {
  id: number;
  name: string;
}