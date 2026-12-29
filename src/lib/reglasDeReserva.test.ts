import { describe, expect, it } from 'vitest';
import {
  borradorDeReglas, leerBorrador, mismasReglas, resumenParaElPasajero, textoDeAnticipacion,
  type LimitesDeReserva,
} from './reglasDeReserva';

const L: LimitesDeReserva = { minAdvanceMinutes: { min: 0, max: 1440 }, maxAdvanceDays: { min: 1, max: 365 } };
const reglas = (b: Parameters<typeof leerBorrador>[0]) => {
  const r = leerBorrador(b, L);
  return 'reglas' in r ? r.reglas : r.error;
};

describe('borrador', () => {
  it('parte los minutos en horas y minutos, y sin tope queda vacío', () => {
    expect(borradorDeReglas({ minAdvanceMinutes: 90, maxAdvanceDays: null })).toEqual({ horas: '1', minutos: '30', dias: '' });
    expect(borradorDeReglas({ minAdvanceMinutes: 0, maxAdvanceDays: 30 })).toEqual({ horas: '0', minutos: '0', dias: '30' });
  });

  it('vuelve a las mismas reglas', () => {
    expect(reglas({ horas: '2', minutos: '0', dias: '' })).toEqual({ minAdvanceMinutes: 120, maxAdvanceDays: null });
    expect(reglas({ horas: '', minutos: '45', dias: ' 14 ' })).toEqual({ minAdvanceMinutes: 45, maxAdvanceDays: 14 });
  });
});

describe('lo que no vale', () => {
  it('decimales, minutos de 60 o más y negativos', () => {
    expect(typeof reglas({ horas: '1.5', minutos: '0', dias: '' })).toBe('string');
    expect(typeof reglas({ horas: '1', minutos: '60', dias: '' })).toBe('string');
    expect(typeof reglas({ horas: '-1', minutos: '0', dias: '' })).toBe('string');
  });

  it('fuera de los límites del servidor', () => {
    expect(reglas({ horas: '24', minutos: '1', dias: '' })).toContain('va de');
    expect(reglas({ horas: '0', minutos: '0', dias: '0' })).toContain('días');
    expect(reglas({ horas: '0', minutos: '0', dias: '366' })).toContain('días');
  });

  it('un tope por debajo del mínimo dejaría sin horas posibles', () => {
    expect(reglas({ horas: '24', minutos: '0', dias: '1' })).toBe('La anticipación máxima tiene que ser mayor que la mínima.');
  });
});

describe('textos', () => {
  it('anticipación legible', () => {
    expect(textoDeAnticipacion(0)).toBe('sin mínimo');
    expect(textoDeAnticipacion(30)).toBe('30 min');
    expect(textoDeAnticipacion(120)).toBe('2 h');
    expect(textoDeAnticipacion(90)).toBe('1 h 30 min');
  });

  it('lo que verá el pasajero', () => {
    expect(resumenParaElPasajero({ minAdvanceMinutes: 0, maxAdvanceDays: null }))
      .toBe('El pasajero puede reservar para cualquier hora futura, sin límite de días. Para antes, pide un viaje «Ahora».');
    expect(resumenParaElPasajero({ minAdvanceMinutes: 120, maxAdvanceDays: 30 }))
      .toBe('El pasajero puede reservar con al menos 2 h de anticipación, hasta 30 días antes. Para antes, pide un viaje «Ahora».');
  });

  it('compara reglas', () => {
    expect(mismasReglas({ minAdvanceMinutes: 30, maxAdvanceDays: null }, { minAdvanceMinutes: 30, maxAdvanceDays: null })).toBe(true);
    expect(mismasReglas({ minAdvanceMinutes: 30, maxAdvanceDays: null }, { minAdvanceMinutes: 30, maxAdvanceDays: 5 })).toBe(false);
  });
});
