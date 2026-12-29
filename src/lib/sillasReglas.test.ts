import { describe, expect, it } from 'vitest';
import {
  borradorDesde, borradorValido, cuerpoDelPut, hayCambios, leerMinutos, leerPorcentaje, repartoDelBorrador,
  vistaPreviaDelReparto, type PreciosDeSillas,
} from './sillas';

const MAX = 50;
// Lo que manda un servidor de antes: sin interruptor general, tipos, anticipación ni reparto.
const vieja: PreciosDeSillas = {
  reserva: { rear_facing: 5, forward_facing: 5, booster: 5 },
  ondemand: { rear_facing: 5, forward_facing: 5, booster: 5 },
  onDemandEnabled: false,
  maxPorClase: { sedan: 4, suv: 4, van: 4 },
};

describe('con un servidor de antes', () => {
  it('el borrador toma lo de siempre y no marca cambios', () => {
    const b = borradorDesde(vieja);
    expect(b.enabled).toBe(true);
    expect(b.tiposActivos).toEqual({ rear_facing: true, forward_facing: true, booster: true });
    expect(b.minAdvance).toBe('30');
    expect(b.modoReparto).toBe('comision');
    expect(hayCambios(b, vieja, MAX)).toBe(false);
  });
});

describe('los campos nuevos', () => {
  it('cada uno distinto es un cambio', () => {
    const b = borradorDesde(vieja);
    expect(hayCambios({ ...b, enabled: false }, vieja, MAX)).toBe(true);
    expect(hayCambios({ ...b, tiposActivos: { ...b.tiposActivos, booster: false } }, vieja, MAX)).toBe(true);
    expect(hayCambios({ ...b, minAdvance: '120' }, vieja, MAX)).toBe(true);
    expect(hayCambios({ ...b, modoReparto: 'chofer' }, vieja, MAX)).toBe(true);
  });

  it('van en el cuerpo del PUT', () => {
    const b = { ...borradorDesde(vieja), enabled: false, minAdvance: ' 120 ', modoReparto: 'porcentaje' as const, choferPct: '60,5' };
    const cuerpo = cuerpoDelPut({ ...b, tiposActivos: { rear_facing: true, forward_facing: false, booster: false } }, MAX);
    expect(cuerpo?.enabled).toBe(false);
    expect(cuerpo?.tiposActivos).toEqual({ rear_facing: true, forward_facing: false, booster: false });
    expect(cuerpo?.minAdvanceMinutes).toBe(120);
    expect(cuerpo?.reparto).toEqual({ modo: 'porcentaje', choferPct: 60.5 });
  });

  it('una anticipación o un porcentaje que no valen no dejan guardar', () => {
    const b = borradorDesde(vieja);
    expect(borradorValido({ ...b, minAdvance: '30.5' }, MAX)).toBe(false);
    expect(borradorValido({ ...b, minAdvance: '10081' }, MAX)).toBe(false);
    expect(borradorValido({ ...b, modoReparto: 'porcentaje', choferPct: '101' }, MAX)).toBe(false);
    expect(cuerpoDelPut({ ...b, modoReparto: 'porcentaje', choferPct: '' }, MAX)).toBeNull();
    // Con otro modo, el porcentaje escrito da igual.
    expect(borradorValido({ ...b, modoReparto: 'chofer', choferPct: 'xx' }, MAX)).toBe(true);
  });

  it('lectores', () => {
    expect(leerMinutos('45')).toBe(45);
    expect(leerMinutos('-1')).toBeNull();
    expect(leerPorcentaje('33,333')).toBe(33.33);
    expect(repartoDelBorrador({ ...borradorDesde(vieja), modoReparto: 'urbont' })).toEqual({ modo: 'urbont', choferPct: 0 });
  });
});

describe('vista previa del reparto', () => {
  it('con la comisión del 25 %, de $5: chofer $3.75 y Urbont $1.25', () => {
    expect(vistaPreviaDelReparto(5, { modo: 'comision', choferPct: 100 }, 25)).toEqual({ chofer: 3.75, urbont: 1.25 });
  });
  it('los otros modos, sin comisión', () => {
    expect(vistaPreviaDelReparto(5, { modo: 'chofer', choferPct: 100 }, 25)).toEqual({ chofer: 5, urbont: 0 });
    expect(vistaPreviaDelReparto(5, { modo: 'urbont', choferPct: 0 }, 25)).toEqual({ chofer: 0, urbont: 5 });
    expect(vistaPreviaDelReparto(5, { modo: 'porcentaje', choferPct: 60 }, 25)).toEqual({ chofer: 3, urbont: 2 });
  });
});
