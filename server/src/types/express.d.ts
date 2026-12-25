export interface AuthUser {
  id: number;
  email: string;
  username: string;
  displayName: string;
  weekStartDay: number;
  timezone: string;
  onboardingCompleted: boolean;
  createdAt: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
