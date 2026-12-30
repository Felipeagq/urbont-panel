import { describe, expect, it } from 'vitest';
import { motivoParaNoApagar, puedeApagar, resumenDeFormasDePago } from './formasDePago';

describe('formas de pago', () => {
  it('se apaga una solo si la otra está encendida', () => {
    expect(puedeApagar('tarjeta', { tarjeta: true, alFinalizar: true })).toBe(true);
    expect(puedeApagar('tarjeta', { tarjeta: true, alFinalizar: false })).toBe(false);
    expect(puedeApagar('alFinalizar', { tarjeta: false, alFinalizar: true })).toBe(false);
    expect(puedeApagar('alFinalizar', { tarjeta: true, alFinalizar: true })).toBe(true);
    // Sin saber cómo está la otra, no se arriesga.
    expect(puedeApagar('tarjeta', { tarjeta: true, alFinalizar: null })).toBe(false);
  });

  it('explica por qué no, y solo cuando de verdad no se puede', () => {
    expect(motivoParaNoApagar('tarjeta', { tarjeta: true, alFinalizar: false })).toMatch(/enciende antes «Pago al finalizar»/);
    expect(motivoParaNoApagar('tarjeta', { tarjeta: true, alFinalizar: true })).toBeNull();
    // Ya apagada: encenderla siempre se puede.
    expect(motivoParaNoApagar('tarjeta', { tarjeta: false, alFinalizar: true })).toBeNull();
  });

  it('resume cómo se cobra', () => {
    expect(resumenDeFormasDePago({ tarjeta: true, alFinalizar: true })).toMatch(/elige/);
    expect(resumenDeFormasDePago({ tarjeta: false, alFinalizar: true })).toMatch(/Por cobrar/);
    expect(resumenDeFormasDePago({ tarjeta: true, alFinalizar: false })).toMatch(/Solo tarjeta/);
    expect(resumenDeFormasDePago({ tarjeta: null, alFinalizar: true })).toBeNull();
  });
});
