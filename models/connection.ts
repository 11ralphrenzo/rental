/** A main meter: the utility company's account that the house sub-meters hang off */
export type Connection = {
  id: string;
  name: string;
  /** The utility this meter supplies, e.g. Electricity */
  utilityId: string;
  /** e.g. VECO or MCWD */
  provider?: string;
  accountNo?: string;
  /** Tag colour, one of the keys in meter-colors.ts */
  color?: string;
  /** The houses fed by this meter */
  propertyIds: string[];
  /** The period-end date whose sub-meter readings have been taken */
  readFor?: Date | string;
  createdAt?: Date;
};

/** One billing paper from the utility company for a main meter */
export type MainBill = {
  id: string;
  connectionId: string;
  /** Period printed on the paper, as ISO dates */
  periodStart: Date | string;
  periodEnd: Date | string;
  /** kWh or cu.m consumed on the main meter */
  units: number;
  amount: number;
  dueDate?: Date | string;
  paid: boolean;
  notes?: string;
  createdAt?: Date;
};

/** A sub-meter reading taken for one house */
export type MeterReading = {
  id: string;
  propertyId: string;
  utilityId: string;
  connectionId: string;
  /** The day the meter was read (the period's "To"), as an ISO date */
  date: Date | string;
  /** The first day of the period this reading closes, if it was given */
  periodFrom?: Date | string;
  /** The meter's reading at the start of the period ("From reading") */
  previousValue?: number;
  value: number;
  createdAt?: Date;
};
