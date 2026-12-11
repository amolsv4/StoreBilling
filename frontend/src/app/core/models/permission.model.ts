/** Mirrors backend `PermissionResponse`. */
export interface Permission {
  id: number;
  code: string;
  name: string;
  module: string;
  description: string | null;
}
