export class AppError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const notFound = (what = 'Registro') => new AppError(404, `${what} não encontrado.`);
export const forbidden = () => new AppError(403, 'Seu perfil não tem permissão para isso.');
