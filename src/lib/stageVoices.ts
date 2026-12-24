/** The Bulbul voices a scene may cast. Anything else sent by a browser is refused. */
export const STAGE_VOICES = [
  "nupur_en_kids", "aditi_en_stories", "ishita_en_stories", "chandrika_en_stories", "rustom_en_suspense", "varun_en_suspense",
  "shubh_en_audiobook", "shubh_en_narration_gentle", "sarang_en_narration", "simran_en_narration", "girish_en_documentary",
  "deven_en_conversation", "dev_en_conversational", "simran_en_conversation", "zarina_en_conversation", "amelia_en_conversational",
  "sophia_en_conversational", "ritu_en_latenight",
  "chhavi_hi_kids", "ritu_hi_kids", "kunal_hi_kids", "ashok_hi_character", "roopa_hi_narration", "roopa_hi_conversational",
  "ratan_hi_latenight_warm", "mahesh_hi_documentary", "amit_hi_conversational", "kabir_hi_conversational", "kavya_hi_conversational",
  "sumit_hi_conversational", "rahul_hi_conversational", "ritu_hi_conversation",
  "ratan_hi_documentary", "shubh_hi_stories_mixed", "shilpa_hi_narration", "suman_hi_companion", "roopa_hi_companion",
] as const;

export type StageVoice = (typeof STAGE_VOICES)[number];
