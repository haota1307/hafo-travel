import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

import { PublicDepartureQuote } from '../../booking/v1/booking';

export const protobufPackage = 'aiagent.v1';

export const protobufFileName = 'ai-agent/v1/ai-agent.proto';

export type KnowledgeListRequest = Record<string, never>;

export interface KnowledgeKey {
  id: string;
}

export interface KnowledgeItem {
  id: string;
  kind: string;
  locale: string;
  title: string;
  path: string;
  status: string;
  chunks: number;
  updatedAt: string;
}

export interface KnowledgeList {
  items: KnowledgeItem[];
}

export interface KnowledgeDetail {
  item?: KnowledgeItem | undefined;
  content: string;
}

export interface KnowledgeDraft {
  locale: string;
  title: string;
  content: string;
}

export interface KnowledgeUpdate {
  id: string;
  draft?: KnowledgeDraft | undefined;
}

export interface KnowledgeToggle {
  id: string;
  enabled: boolean;
}

export interface KnowledgeSelection {
  id: string;
  updatedAt: string;
}

export interface KnowledgeBatch {
  items: KnowledgeSelection[];
}

export interface KnowledgeQuery {
  locale: string;
  query: string;
}

export interface KnowledgeMatch {
  kind: string;
  title: string;
  path: string;
  excerpt: string;
  similarity: number;
}

export interface KnowledgeResults {
  items: KnowledgeMatch[];
}

export interface Preferences {
  items: Preference[];
}

export interface Preference {
  id: string;
  text: string;
}

export interface Owner {
  userId: string;
}

export interface ConversationKey {
  userId: string;
  id: string;
}

export interface Acknowledgement {
  ok: boolean;
}

export interface ConversationList {
  items: ConversationTitle[];
}

export interface ConversationTitle {
  id: string;
  title: string;
}

export interface Conversation {
  turns: ConversationTurn[];
}

export interface ConversationTurn {
  message: string;
  reply?: AssistantReply | undefined;
}

export interface AssistantRequest {
  locale: string;
  message: string;
  history: ChatLine[];
  summary?: string | undefined;
  selection?: TourSelection | undefined;
  userId?: string | undefined;
  conversationId?: string | undefined;
}

export interface TourSelection {
  slug: string;
  departureId?: string | undefined;
  adultCount?: number | undefined;
  childCount?: number | undefined;
  infantCount?: number | undefined;
}

export interface ChatLine {
  role: string;
  text: string;
}

export interface AssistantEvent {
  stage?: string | undefined;
  delta?: string | undefined;
  result?: AssistantResponse | undefined;
}

export interface AssistantResponse {
  reply?: AssistantReply | undefined;
  summary?: string | undefined;
  conversationId?: string | undefined;
}

export interface AssistantReply {
  text: string;
  sources: SourceLink[];
  tours: SuggestedTour[];
  contact?: boolean | undefined;
  quotes: PublicDepartureQuote[];
  preference?: Preference | undefined;
  comparison?: TourComparison | undefined;
}

export interface TourComparison {
  items: ComparedTour[];
}

export interface ComparedTour {
  position: number;
  title: string;
  path: string;
  durationDays?: number | undefined;
  highlight?: string | undefined;
  averageRating?: number | undefined;
  reviewCount: number;
  departureDate?: string | undefined;
  priceVnd?: number | undefined;
  remainingSeats?: number | undefined;
  totalVnd?: number | undefined;
  issue?: string | undefined;
}

export interface SourceLink {
  title: string;
  path: string;
}

export interface SuggestedTour {
  title: string;
  path: string;
  slug: string;
  fromPriceVnd?: number | undefined;
  departureDate?: string | undefined;
  departureId?: string | undefined;
}

export const AIAGENT_V1_PACKAGE_NAME = 'aiagent.v1';

export interface AssistantServiceClient {
  stream(
    request: AssistantRequest,
    metadata?: Metadata,
  ): Observable<AssistantEvent>;
  send(
    request: AssistantRequest,
    metadata?: Metadata,
  ): Observable<AssistantResponse>;
}

export interface AssistantServiceController {
  stream(
    request: AssistantRequest,
    metadata?: Metadata,
  ): Observable<AssistantEvent>;
  send(
    request: AssistantRequest,
    metadata?: Metadata,
  ):
    | Promise<AssistantResponse>
    | Observable<AssistantResponse>
    | AssistantResponse;
}

export const ASSISTANT_SERVICE_NAME = 'AssistantService';

export interface KnowledgeServiceClient {
  list(
    request: KnowledgeListRequest,
    metadata?: Metadata,
  ): Observable<KnowledgeList>;
  read(request: KnowledgeKey, metadata?: Metadata): Observable<KnowledgeDetail>;
  create(
    request: KnowledgeDraft,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  update(
    request: KnowledgeUpdate,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  delete(
    request: KnowledgeKey,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  setEnabled(
    request: KnowledgeToggle,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  bulkEnable(
    request: KnowledgeBatch,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  bulkDisable(
    request: KnowledgeBatch,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  sync(request: KnowledgeKey, metadata?: Metadata): Observable<Acknowledgement>;
  preview(
    request: KnowledgeQuery,
    metadata?: Metadata,
  ): Observable<KnowledgeResults>;
}

export interface KnowledgeServiceController {
  list(
    request: KnowledgeListRequest,
    metadata?: Metadata,
  ): Promise<KnowledgeList> | Observable<KnowledgeList> | KnowledgeList;
  read(
    request: KnowledgeKey,
    metadata?: Metadata,
  ): Promise<KnowledgeDetail> | Observable<KnowledgeDetail> | KnowledgeDetail;
  create(
    request: KnowledgeDraft,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  update(
    request: KnowledgeUpdate,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  delete(
    request: KnowledgeKey,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  setEnabled(
    request: KnowledgeToggle,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  bulkEnable(
    request: KnowledgeBatch,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  bulkDisable(
    request: KnowledgeBatch,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  sync(
    request: KnowledgeKey,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  preview(
    request: KnowledgeQuery,
    metadata?: Metadata,
  ):
    Promise<KnowledgeResults> | Observable<KnowledgeResults> | KnowledgeResults;
}

export const KNOWLEDGE_SERVICE_NAME = 'KnowledgeService';

export interface ConversationServiceClient {
  list(request: Owner, metadata?: Metadata): Observable<ConversationList>;
  read(request: ConversationKey, metadata?: Metadata): Observable<Conversation>;
  delete(
    request: ConversationKey,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  listPreferences(request: Owner, metadata?: Metadata): Observable<Preferences>;
  confirmPreference(
    request: ConversationKey,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
  forgetPreference(
    request: ConversationKey,
    metadata?: Metadata,
  ): Observable<Acknowledgement>;
}

export interface ConversationServiceController {
  list(
    request: Owner,
    metadata?: Metadata,
  ):
    Promise<ConversationList> | Observable<ConversationList> | ConversationList;
  read(
    request: ConversationKey,
    metadata?: Metadata,
  ): Promise<Conversation> | Observable<Conversation> | Conversation;
  delete(
    request: ConversationKey,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  listPreferences(
    request: Owner,
    metadata?: Metadata,
  ): Promise<Preferences> | Observable<Preferences> | Preferences;
  confirmPreference(
    request: ConversationKey,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
  forgetPreference(
    request: ConversationKey,
    metadata?: Metadata,
  ): Promise<Acknowledgement> | Observable<Acknowledgement> | Acknowledgement;
}

export const CONVERSATION_SERVICE_NAME = 'ConversationService';

export const ASSISTANT_SERVICE_METHODS = {
  STREAM: 'Stream',
  SEND: 'Send',
} as const;

export const KNOWLEDGE_SERVICE_METHODS = {
  LIST: 'List',
  READ: 'Read',
  CREATE: 'Create',
  UPDATE: 'Update',
  DELETE: 'Delete',
  SET_ENABLED: 'SetEnabled',
  BULK_ENABLE: 'BulkEnable',
  BULK_DISABLE: 'BulkDisable',
  SYNC: 'Sync',
  PREVIEW: 'Preview',
} as const;

export const CONVERSATION_SERVICE_METHODS = {
  LIST: 'List',
  READ: 'Read',
  DELETE: 'Delete',
  LIST_PREFERENCES: 'ListPreferences',
  CONFIRM_PREFERENCE: 'ConfirmPreference',
  FORGET_PREFERENCE: 'ForgetPreference',
} as const;
