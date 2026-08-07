-- PokéCompanion Row Level Security Policies
-- Ensures user isolation: each user can only access their own data
-- Requirements: 9.3 (enforce RLS), 9.4 (reject access to other users' data with 403)

-- ============================================================================
-- Profiles: users can only read/update/insert their own profile
-- ============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- ============================================================================
-- Teams: users can only CRUD their own teams
-- ============================================================================
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own teams"
  ON teams FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own teams"
  ON teams FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own teams"
  ON teams FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own teams"
  ON teams FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================================
-- Battle Sessions: users can only access their own sessions
-- ============================================================================
ALTER TABLE battle_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own battle sessions"
  ON battle_sessions FOR ALL
  USING (auth.uid() = user_id);

-- ============================================================================
-- Team Builder Conversations: users can only access their own conversations
-- ============================================================================
ALTER TABLE team_builder_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can CRUD own conversations"
  ON team_builder_conversations FOR ALL
  USING (auth.uid() = user_id);

-- ============================================================================
-- AI Usage: users can only view their own usage records
-- ============================================================================
ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own usage"
  ON ai_usage FOR SELECT
  USING (auth.uid() = user_id);

-- ============================================================================
-- AI Daily Usage: users can only view their own daily stats
-- ============================================================================
ALTER TABLE ai_daily_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own daily usage"
  ON ai_daily_usage FOR SELECT
  USING (auth.uid() = user_id);
