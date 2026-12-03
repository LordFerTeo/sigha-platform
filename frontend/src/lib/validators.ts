export function soloDigitos(valor: string, maxLen = 10): string {
  return valor.replace(/\D/g, "").slice(0, maxLen);
}

export function validarCedulaEC(cedula: string): string | null {
  const ced = cedula.trim();
  if (!ced) return "Ingresa el número de cédula.";
  if (!/^\d{10}$/.test(ced)) return "La cédula debe tener exactamente 10 dígitos numéricos.";

  const prov = parseInt(ced.slice(0, 2), 10);
  if ((prov < 1 || prov > 24) && prov !== 30) {
    return "Código de provincia inválido (debe ser 01–24 o 30).";
  }

  const tercerDigito = parseInt(ced[2], 10);
  if (tercerDigito > 5) {
    return "El tercer dígito debe estar entre 0 y 5 para persona natural.";
  }

  const coef = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let suma = 0;
  for (let i = 0; i < 9; i++) {
    let val = parseInt(ced[i], 10) * coef[i];
    if (val >= 10) val -= 9;
    suma += val;
  }
  const verificador = (10 - (suma % 10)) % 10;
  if (verificador !== parseInt(ced[9], 10)) {
    return "La cédula ingresada no es válida (dígito verificador incorrecto).";
  }
  return null;
}

export function validarCorreo(correo: string): string | null {
  const mail = correo.trim().toLowerCase();
  if (!mail) return "Ingresa tu correo institucional.";
  if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(mail)) {
    return "Ingresa un formato de correo válido (ej. usuario@institucion.edu.ec).";
  }
  return null;
}

export interface FortalezaClave {
  score: number;
  etiqueta: string;
  colorBarra: string;
  checks: {
    minLen: boolean;
    upper: boolean;
    lower: boolean;
    number: boolean;
  };
}

export function evaluarFortalezaClave(pass: string): FortalezaClave {
  const checks = {
    minLen: pass.length >= 8,
    upper: /[A-Z]/.test(pass),
    lower: /[a-z]/.test(pass),
    number: /\d/.test(pass),
  };
  const score = Object.values(checks).filter(Boolean).length;
  if (score <= 1) return { score, etiqueta: "Muy débil", colorBarra: "bg-red-500", checks };
  if (score === 2) return { score, etiqueta: "Débil", colorBarra: "bg-amber-500", checks };
  if (score === 3) return { score, etiqueta: "Aceptable", colorBarra: "bg-blue-500", checks };
  return { score, etiqueta: "Segura", colorBarra: "bg-emerald-500", checks };
}

export function validarClaveFuerte(pass: string): string | null {
  if (!pass) return "Ingresa una contraseña.";
  const { checks } = evaluarFortalezaClave(pass);
  if (!checks.minLen) return "Debe tener al menos 8 caracteres.";
  if (!checks.upper || !checks.lower || !checks.number) {
    return "Incluye al menos una mayúscula, una minúscula y un número.";
  }
  return null;
}
