# Requirements Document

## Introduction

German Speaking Trainer is a web application for learning German through speaking practice, modeled after EnglishCentral. The application presents German video/audio content organized by topic, allows users to follow along with speakers, records their speech, compares pronunciation against a standard, and provides scoring. It supports inline word/phrase translation, text-to-speech, and AI-generated follow-up exercises. The system stores all data both locally (GitHub-backed) and remotely (AWS), enabling easy redeployment across AWS accounts.

## Glossary

- **App**: The German Speaking Trainer web application
- **Learner**: The user of the application who is learning German
- **Content_Item**: A single piece of learning content (video, audio, or generated media) with associated German text, translations, and metadata
- **Speaking_Session**: A single recording session where the Learner follows a speaker and records their own pronunciation of a Content_Item
- **Speech_Analyzer**: The AI subsystem that compares Learner speech against standard pronunciation and produces scores
- **TTS_Engine**: The text-to-speech subsystem that produces audio playback of German words and phrases
- **Translation_Service**: The AI subsystem that provides German-to-English translations of words and phrases
- **Exercise_Generator**: The AI subsystem that creates follow-up exercises based on completed Speaking_Sessions
- **Scoring_Engine**: The subsystem that calculates, accumulates, and tracks pronunciation scores
- **Content_Library**: The collection of all Content_Items available for practice, organized by topic and difficulty
- **Data_Sync_Service**: The subsystem responsible for synchronizing data between local storage and AWS remote storage
- **Local_Store**: The local file-based data storage (backed by GitHub) that serves as the authoritative data source
- **Remote_Store**: The AWS-based cloud data storage that mirrors the Local_Store

## Requirements

### Requirement 1: Content Browsing and Selection

**User Story:** As a Learner, I want to browse and select German speaking content by topic and difficulty, so that I can practice with material that matches my interests and level.

#### Acceptance Criteria

1. THE App SHALL display Content_Items organized by topic categories including political/economic, science, and daily life
2. WHEN a Learner selects a topic category, THE App SHALL display all Content_Items within that category
3. THE App SHALL indicate the difficulty level of each Content_Item using a beginner, intermediate, or advanced classification
4. WHEN a Learner selects a Content_Item, THE App SHALL load the associated media, German transcript, and English translations
5. THE Content_Library SHALL contain Content_Items sourced from publicly available German media and AI-generated content

### Requirement 2: Speaking Practice Session

**User Story:** As a Learner, I want to follow a German speaker and record my own pronunciation, so that I can practice speaking German and receive feedback.

#### Acceptance Criteria

1. WHEN a Content_Item with video is loaded, THE App SHALL play the video with a translucent overlay layer displaying the current segment's German text as clickable subtitles
2. WHEN a Content_Item with audio-only is loaded, THE App SHALL display a cover image with the same overlay layer for subtitles and interaction
3. WHEN a segment finishes playing, THE App SHALL pause playback and prompt the Learner to record their pronunciation of that segment via the overlay UI
4. WHILE the Learner is recording, THE App SHALL display the German text of the current segment as a visual guide within the overlay
5. WHEN the Learner finishes recording a segment, THE Speech_Analyzer SHALL compare the recording against the standard pronunciation
6. WHEN analysis is complete, THE Scoring_Engine SHALL display a pronunciation score for that segment within the overlay
7. THE App SHALL allow the Learner to replay any segment and re-record their pronunciation

### Requirement 3: Pronunciation Scoring

**User Story:** As a Learner, I want to receive detailed pronunciation scores, so that I can track my progress and identify areas for improvement.

#### Acceptance Criteria

1. WHEN a segment recording is analyzed, THE Scoring_Engine SHALL produce a score normalized to the text length of the segment
2. THE Scoring_Engine SHALL calculate a maximum achievable score per Content_Item based on the total text length of all segments
3. WHEN a Speaking_Session is completed, THE Scoring_Engine SHALL calculate an accumulated score for that Content_Item
4. THE Scoring_Engine SHALL maintain a cumulative score across all Content_Items the Learner has practiced
5. THE Scoring_Engine SHALL calculate and display a weekly score summarizing the Learner's practice within the current week
6. WHEN a Learner views their profile, THE App SHALL display the accumulated score per Content_Item, total score across all Content_Items, and weekly score

### Requirement 4: Inline Translation and Pronunciation Support

**User Story:** As a Learner, I want to tap any German word or phrase to hear its pronunciation and see its English translation, so that I can learn vocabulary in context.

#### Acceptance Criteria

1. WHEN a Learner clicks a German word in the transcript, THE App SHALL highlight the selected word
2. WHEN a word is selected, THE TTS_Engine SHALL play the audio pronunciation of that word
3. WHEN a word is selected, THE Translation_Service SHALL display the English translation of that word inline
4. WHEN a Learner selects a phrase (multiple consecutive words), THE TTS_Engine SHALL play the audio pronunciation of the full phrase
5. WHEN a phrase is selected, THE Translation_Service SHALL display the English translation of the full phrase inline
6. THE App SHALL display translations without navigating away from the current Content_Item view

### Requirement 5: Follow-Up Exercises

**User Story:** As a Learner, I want optional follow-up exercises after each speaking session, so that I can reinforce what I practiced.

#### Acceptance Criteria

1. WHEN a Speaking_Session is completed, THE Exercise_Generator SHALL produce follow-up exercises based on the vocabulary and phrases from that session
2. WHEN exercises are generated, THE App SHALL present the Learner with the option to start exercises or skip them
3. WHEN the Learner chooses to skip, THE App SHALL return to the Content_Library without penalty
4. THE Exercise_Generator SHALL produce exercises that test vocabulary recall, phrase construction, and listening comprehension
5. WHEN the Learner completes an exercise set, THE App SHALL display a summary of correct and incorrect answers

### Requirement 6: Dual Data Storage and Synchronization

**User Story:** As a Learner, I want all my data stored both locally and in AWS, so that I never lose progress even if my AWS account is terminated.

#### Acceptance Criteria

1. THE Data_Sync_Service SHALL store all Learner data (scores, progress, recordings, preferences) AND all binary assets (audio files, video files, TTS cache, generated media) in both the Local_Store and the Remote_Store
2. THE Local_Store SHALL store structured data as JSON files and binary assets as their native file formats (mp3, mp4, webm), using Git LFS for files exceeding Git's recommended size limits
3. WHEN data or a binary asset is written to the Remote_Store, THE Data_Sync_Service SHALL also write the same data or asset to the Local_Store
4. WHEN data or a binary asset is written to the Local_Store, THE Data_Sync_Service SHALL also write the same data or asset to the Remote_Store
5. IF a conflict exists between Local_Store and Remote_Store, THEN THE Data_Sync_Service SHALL treat the Local_Store as the authoritative source
6. THE Data_Sync_Service SHALL support full data export (structured data AND binary blobs) from Local_Store to a new Remote_Store instance, reconstructing the complete AWS state
7. THE Local_Store SHALL be a complete mirror of the Remote_Store such that no data loss occurs if the AWS account is terminated

### Requirement 7: Easy Redeployment

**User Story:** As a Learner, I want to easily redeploy the application to a new AWS account and restore all my data, so that I can continue learning without interruption when switching accounts.

#### Acceptance Criteria

1. THE App SHALL provide a single deployment command using AWS CDK that provisions all required AWS resources in a new account
2. WHEN deployed to a new AWS account, THE Data_Sync_Service SHALL import all data from the Local_Store into the new Remote_Store
3. WHEN redeployment is complete, THE App SHALL resume operation with all historical scores, progress, and Content_Items intact
4. THE App SHALL store infrastructure definitions as code in the same GitHub repository as the Local_Store
5. THE App SHALL not depend on any AWS resource identifiers that are specific to a particular AWS account

### Requirement 8: Content Generation and Import

**User Story:** As a Learner, I want the system to generate new speaking content using AI and import real video content, so that the Content_Library grows over time with fresh material.

#### Acceptance Criteria

1. THE App SHALL use AWS Bedrock to generate German text content for new Content_Items across configured topic categories
2. THE App SHALL use Amazon Polly to generate standard German audio pronunciation for generated text content with word-level timestamps
3. THE App SHALL use Amazon Bedrock image generation to produce contextual thumbnail images for Content_Items that lack video
4. WHEN generating a Content_Item, THE App SHALL produce the German transcript, segment boundaries, word-level timestamps, English translations, and a cover image
5. THE Content_Library SHALL support importing video content (mp4) from sources including Deutsche Welle, Bundestag, YouTube, and local files, preserving the original video for overlay playback
6. WHEN importing video content, THE App SHALL extract the audio track separately for speech analysis, generate segment boundaries, word-level timestamps, and English translations
7. WHEN importing content, THE CLI SHALL prompt for a license classification (owned, cc-educational, public-domain, personal-use-only) and store it as metadata
8. THE App SHALL NOT generate video content, as no AI video generation service is available; video must be imported from external sources
9. ALL AI-generated content (text, audio, images) SHALL be classified as `license: "owned"` and `monetizable: true`

### Requirement 9: Web Application Interface

**User Story:** As a Learner, I want to access the application through a web browser on my laptop, so that I can practice German speaking conveniently.

#### Acceptance Criteria

1. THE App SHALL be accessible through a modern web browser without requiring installation of native applications
2. THE App SHALL request microphone access from the browser for recording Learner speech
3. THE App SHALL provide a responsive layout optimized for laptop screen sizes
4. THE App SHALL be architected with a separation between frontend and backend that allows future extension to mobile clients
5. WHILE the App is in use, THE App SHALL maintain session state so that the Learner can resume interrupted Speaking_Sessions

### Requirement 10: AI-Powered Speech Analysis

**User Story:** As a Learner, I want AI to analyze my pronunciation at the sentence and word level, so that I receive accurate and detailed feedback.

#### Acceptance Criteria

1. WHEN a recording is submitted, THE Speech_Analyzer SHALL transcribe the Learner's speech into text
2. WHEN transcription is complete, THE Speech_Analyzer SHALL compare the transcribed text against the expected German text at the word level
3. THE Speech_Analyzer SHALL evaluate pronunciation correctness for each word in the segment
4. WHEN analysis is complete, THE Speech_Analyzer SHALL provide per-word feedback indicating correct, partially correct, or incorrect pronunciation
5. THE Speech_Analyzer SHALL produce an overall segment score that weights word-level scores by word length and complexity

### Requirement 11: Content Licensing and Disclaimer

**User Story:** As the solo developer-user, I want clear licensing metadata on all content and a visible disclaimer, so that I know which content is safe to monetize later and which is personal-use only.

#### Acceptance Criteria

1. THE App SHALL display a licensing disclaimer banner stating that imported third-party content is for personal educational use only and is not licensed for commercial redistribution
2. THE disclaimer SHALL be visible on first launch and accessible from the Settings page at any time
3. EACH Content_Item SHALL store a `license` field with one of: `owned`, `cc-educational`, `public-domain`, `personal-use-only`
4. EACH Content_Item SHALL store a `monetizable` boolean field derived from its license classification
5. THE App SHALL display a visual badge on each Content_Item in the browser indicating whether it is monetizable or personal-use-only
6. WHEN the user considers monetization, THE App SHALL provide a filter to show only monetizable content (AI-generated, public domain, or owned)
