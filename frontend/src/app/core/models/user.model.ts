/** Matches backend `CreateUserRequest`. The initial password is set here; an admin can replace it later (see `UserResetPasswordRequest`). */
export interface UserCreateRequest {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  organizationId: number | null;
  allStoreAccess: boolean;
  storeIds: number[];
  roleCodes: string[];
}

/** Matches backend `UpdateUserRequest` - username, email and password are not updatable. */
export interface UserUpdateRequest {
  firstName: string;
  lastName: string;
  phone: string;
  organizationId: number | null;
  allStoreAccess: boolean;
  active: boolean;
  accountLocked: boolean;
  storeIds: number[];
  roleCodes: string[];
}

/** Matches backend `ResetPasswordRequest` (`PUT /users/{id}/password`). The backend accepts 8-72 characters (72 bytes at most). */
export interface UserResetPasswordRequest {
  newPassword: string;
}

/** Mirrors backend `UserResponse`. Named `AppUser` (not `User`) to avoid clashing with the DOM's global `User` type. */
export interface AppUser {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  organizationId: number | null;
  allStoreAccess: boolean;
  active: boolean;
  accountLocked: boolean;
  lastLoginDate: string | null;
  roleCodes: string[];
  storeIds: number[];
  createdDate: string;
  updatedDate: string;
}
