import { describe, expect, it } from 'vitest';
import {
  ETIQUETA_ESTADO, aInputFecha, borradorDeCampana, borradorVacio, cuerpoDelBorrador, etiquetaDeServicios, TODOS_LOS_SERVICIOS, puedeEditarCampanas, puedeVerCampanas,
  semaforo, semaforoDeAdvertencias, tasasDelBorrador, tipoDe, usd, vigencia, type Campana,
} from './campaigns';

const CAMPANA: Campana = {
  id: 'c1', code: 'OCEAN20', accountId: null, companyName: 'Hotel Ocean', eventName: null,
  discountPct: 20, retentionPct: 30, companyRebatePct: 0,
  startsAt: null, expiresAt: null, maxServices: null, maxPerUser: 2,
  minMarginUsd: 1, minMarginPct: null, discountBase: 'recorrido', serviceTypes: ['on_demand', 'scheduled', 'hourly', 'airport', 'valet'], status: 'active', blockReason: null,
};

describe('permisos (cosméticos: el servidor es la barrera)', () => {
  it('editan owner y operations; finance sólo ve', () => {
    expect(puedeEditarCampanas('owner')).toBe(true);
    expect(puedeEditarCampanas('operations')).toBe(true);
    expect(puedeEditarCampanas('finance')).toBe(false);
    expect(puedeVerCampanas('finance')).toBe(true);
    for (const rol of ['analyst', 'support', 'developer', null, undefined]) {
      expect(puedeVerCampanas(rol as string | null | undefined), String(rol)).toBe(false);
    }
  });
});

describe('semáforo del margen', () => {
  it('rojo si pierde, ámbar si queda bajo el mínimo, verde si no', () => {
    expect(semaforo({ loss: true, belowMin: true })).toBe('rojo');
    expect(semaforo({ loss: false, belowMin: true })).toBe('ambar');
    expect(semaforo({ loss: false, belowMin: false })).toBe('verde');
  });

  it('de una lista de advertencias, el peor', () => {
    expect(semaforoDeAdvertencias([])).toBe('verde');
    expect(semaforoDeAdvertencias(undefined)).toBe('verde');
    expect(semaforoDeAdvertencias([{ code: 'BELOW_MIN_MARGIN', message: '' }])).toBe('ambar');
    expect(semaforoDeAdvertencias([{ code: 'BELOW_MIN_MARGIN', message: '' }, { code: 'LOSS', message: '' }])).toBe('rojo');
  });
});

describe('formatos', () => {
  it('dólares con dos decimales', () => {
    expect(usd(7.22)).toBe('$7.22');
    expect(usd(-2.78)).toBe('-$2.78');
    expect(usd(null)).toBe('$0.00');
  });

  it('vigencia', () => {
    expect(vigencia({ startsAt: null, expiresAt: null })).toBe('Sin fechas');
    expect(vigencia({ startsAt: '2027-01-10T12:00:00Z', expiresAt: null })).toMatch(/^Desde /);
    expect(vigencia({ startsAt: null, expiresAt: '2027-01-10T12:00:00Z' })).toMatch(/^Hasta /);
  });
});

describe('borrador del formulario', () => {
  it('ida y vuelta: campaña → borrador → cuerpo', () => {
    const cuerpo = cuerpoDelBorrador(borradorDeCampana(CAMPANA));
    expect(cuerpo).toMatchObject({
      companyName: 'Hotel Ocean', eventName: null, code: 'OCEAN20', discountPct: '20', retentionPct: '30',
      maxServices: null, maxPerUser: '2', minMarginUsd: '1', minMarginPct: null, startsAt: null, expiresAt: null,
    });
  });

  it('el código va en mayúsculas y la fecha local a ISO', () => {
    const b = { ...borradorVacio(), code: ' ocean20 ', startsAt: '2027-01-10T08:30' };
    const c = cuerpoDelBorrador(b);
    expect(c.code).toBe('OCEAN20');
    expect(c.startsAt).toBe(new Date('2027-01-10T08:30').toISOString());
  });

  it('aInputFecha deja la hora local del navegador', () => {
    const iso = new Date('2027-01-10T08:30').toISOString();
    expect(aInputFecha(iso)).toBe('2027-01-10T08:30');
    expect(aInputFecha(null)).toBe('');
    expect(aInputFecha('basura')).toBe('');
  });

  it('el simulador espera a tener descuento y retención', () => {
    expect(tasasDelBorrador(borradorVacio())).toBeNull();
    expect(tasasDelBorrador({ ...borradorVacio(), discountPct: '20', retentionPct: '30' })).toMatchObject({
      discountPct: '20', retentionPct: '30', companyRebatePct: '0',
    });
  });
});

describe('servicios de la campaña', () => {
  it('un borrador nuevo vale para todos; el cuerpo los manda en el orden de la lista', () => {
    expect(borradorVacio().serviceTypes).toEqual(TODOS_LOS_SERVICIOS);
    const c = cuerpoDelBorrador({ ...borradorVacio(), serviceTypes: ['valet', 'hourly'] });
    expect(c.serviceTypes).toEqual(['hourly', 'valet']);
  });
  it('la etiqueta de la lista', () => {
    expect(etiquetaDeServicios(TODOS_LOS_SERVICIOS)).toBe('Todos los servicios');
    expect(etiquetaDeServicios(['valet', 'airport'])).toBe('Aeropuerto / puerto, Valet');
    expect(etiquetaDeServicios(undefined)).toBe('Todos los servicios');
  });
  it('una campaña sin la lista (servidor viejo) se edita como «todos»', () => {
    expect(borradorDeCampana({ ...CAMPANA, serviceTypes: [] }).serviceTypes).toEqual(TODOS_LOS_SERVICIOS);
  });
});

describe('cuentas corporativas en la campaña', () => {
  it('una campaña nueva arranca con el 20 % de descuento y sin empresa', () => {
    expect(borradorVacio()).toMatchObject({ discountPct: '20', accountId: '' });
  });

  it('con empresa se manda su id y no el nombre: lo pone el servidor', () => {
    const c = cuerpoDelBorrador({ ...borradorVacio(), accountId: 'a1', companyName: 'Escrito a mano' });
    expect(c.accountId).toBe('a1');
    expect('companyName' in c).toBe(false);
  });

  it('sin empresa (campañas antiguas) se manda el nombre y accountId null', () => {
    const c = cuerpoDelBorrador(borradorDeCampana(CAMPANA));
    expect(c).toMatchObject({ accountId: null, companyName: 'Hotel Ocean' });
  });

  it('una promoción no manda empresa ni devolución, aunque el borrador las tenga', () => {
    const c = cuerpoDelBorrador({ ...borradorVacio('promotion'), accountId: 'a1', companyRebatePct: '50', companyName: ' Navidad 2026 ' });
    expect(c).toMatchObject({ kind: 'promotion', accountId: null, companyName: 'Navidad 2026', companyRebatePct: 0 });
  });

  it('el tipo va en el cuerpo y una campaña sin tipo (servidor viejo) es de empresa', () => {
    expect(borradorVacio().kind).toBe('corporate');
    expect(cuerpoDelBorrador(borradorVacio()).kind).toBe('corporate');
    expect(tipoDe(CAMPANA)).toBe('corporate');
    expect(borradorDeCampana({ ...CAMPANA, kind: 'promotion' }).kind).toBe('promotion');
  });

  it('los estados con los nombres del cliente: suspender y cancelar', () => {
    expect(ETIQUETA_ESTADO.blocked).toBe('Suspendida');
    expect(ETIQUETA_ESTADO.inactive).toBe('Cancelada');
  });
});
