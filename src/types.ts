export interface Ticket {
  id: string;
  number: string;
  name: string;
  phone: string;
  joinedAt: string;
  status: "waiting" | "called" | "completed" | "noshow";
  guichet: string | null;
  alertOffset: number;
  appointmentTime: string | null;
}

export interface Service {
  id: string;
  name: string;
  prefix: string;
  avgWaitTime: number;
  currentNumber: number;
  lastNumber: number;
  activeGuichets: string[];
  queue: Ticket[];
}

export interface Establishment {
  id: string;
  name: string;
  phase: number;
  sector: "Santé" | "Finance" | "Administration" | "Commerces";
  location: string;
  rating: number;
  services: Service[];
  latitude?: number;
  longitude?: number;
}

export interface TicketDetailsResponse {
  ticket: Ticket;
  establishmentId: string;
  establishmentName: string;
  serviceId: string;
  serviceName: string;
  currentNumber: number;
  position: number;
  estimatedWaitTime: number;
}
