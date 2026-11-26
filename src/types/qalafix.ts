export type Language = 'ru' | 'kz' | 'en';

export type IssueCategory =
  | 'roads'
  | 'lighting'
  | 'sidewalks'
  | 'cleanliness'
  | 'safety'
  | 'public_spaces'
  | 'other';

export type IssueStatus =
  | 'detected'
  | 'under_review'
  | 'accepted'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type IssuePriority = 'low' | 'medium' | 'high' | 'critical';

export type UserRole = 'citizen' | 'admin';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface IssueImage {
  id: number;
  issue_id: number;
  image_url: string;
  image_type: 'initial' | 'update';
  created_at: string;
}

export interface IssueStatusHistoryItem {
  id: number;
  issue_id: number;
  previous_status: IssueStatus | null;
  new_status: IssueStatus;
  comment: string;
  changed_by: number | null;
  changed_by_name?: string;
  created_at: string;
}

export interface IssueComment {
  id: number;
  issue_id: number;
  user_id: number;
  author_name: string;
  author_role: UserRole;
  text: string;
  created_at: string;
}

export interface IssueRecord {
  id: number;
  title: string;
  description: string;
  category: IssueCategory;
  status: IssueStatus;
  priority: IssuePriority;
  city: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  user_id: number;
  author_name?: string;
  created_at: string;
  updated_at: string;
  source_type: 'demo' | 'citizen_photo' | 'citizen_map';
  demo_flag: boolean;
  duplicate_of_id?: number | null;
  confirmations_count: number;
  user_confirmed?: boolean;
  user_subscribed?: boolean;
  images: IssueImage[];
  history?: IssueStatusHistoryItem[];
  comments?: IssueComment[];
}

export interface NotificationItem {
  id: number;
  user_id: number;
  issue_id: number;
  issue_title?: string;
  text: string;
  read_status: boolean;
  created_at: string;
}

export interface DuplicateCandidate {
  id: number;
  title: string;
  category: IssueCategory;
  status: IssueStatus;
  address: string;
  distance_meters: number;
  similarity_score: number;
  demo_flag: boolean;
  image_url?: string;
}

export interface PhotoAuthenticityResult {
  isRealPhoto: boolean;
  isAiGenerated: boolean;
  authenticityVerdict: 'authentic' | 'ai_generated' | 'manipulated' | 'not_a_real_photo';
  confidence: number;
  reason: string;
  detectedSignals: string[];
}

export interface AIVisionAnalysis {
  issueType: string;
  category: IssueCategory;
  title: string;
  description: string;
  preliminarySeverity: string;
  preliminaryPriority: IssuePriority;
  duplicateHints: string[];
  disclaimer: string;
  authenticity?: PhotoAuthenticityResult;
}

export interface AnalyticsOverview {
  total: number;
  resolved: number;
  underReview: number;
  inProgress: number;
  detected: number;
  accepted: number;
  rejected: number;
  demoCount: number;
  realCount: number;
  citiesCount: number;
  byCategory: { category: IssueCategory; count: number }[];
  byDistrict: { district: string; count: number; resolved: number }[];
  byCity: { city: string; count: number }[];
  byDate: { date: string; count: number; resolved: number }[];
  hotspots: {
    district: string;
    street: string;
    count: number;
    latitude: number;
    longitude: number;
  }[];
  recurringPatterns: {
    category: IssueCategory;
    district: string;
    count: number;
  }[];
}

export type ForumTopicType = 'complaint' | 'discussion' | 'proposal' | 'question';

export interface ForumReply {
  id: number;
  post_id: number;
  user_id: number;
  author_name: string;
  author_role: UserRole;
  content: string;
  created_at: string;
}

export interface ForumPost {
  id: number;
  title: string;
  content: string;
  topic_type: ForumTopicType;
  district: string;
  related_issue_id: number | null;
  related_issue_title?: string | null;
  user_id: number;
  author_name: string;
  author_role: UserRole;
  demo_flag: boolean;
  pinned: boolean;
  likes_count: number;
  replies_count: number;
  user_liked?: boolean;
  created_at: string;
  updated_at: string;
  replies?: ForumReply[];
}
