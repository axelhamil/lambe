# Features and their proof

Everything Lambë does, one line each, with what proves it. Use it when you slim or rewrite code: a line may change its proof, never lose it.

- **Proof** names a test file, then the tests in it. Run one with `bun test -t <name>` in its package (for a name starting with `%s_`, leave the `%s` out). A bench is named by its command.
- **Real browser** says how to replay the line by hand, only when the tests are not enough. **Real browser only** means no test covers it.
- A new feature adds its line here, in the same pull request.

## Pages

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| P1 | The toolbar icon and `Alt+L` translate the page, on a tab Lambë never touched too | `background.test.ts`: `the_icon_both_shortcuts_and_the_menu_each_send_their_request_to_the_tab`; `activate-tab.use-case.test.ts`: `missing_page_script_is_injected_then_toggled` | Press each one on a fresh tab |
| P2 | A second press shows the original, a third the translation, with no request | `page-translation.test.ts`: `second_toggle_shows_original_without_calling_the_translator`, `third_toggle_shows_translated_without_calling_the_translator` | |
| P3 | The original comes back exactly as the site wrote it | `dom-page-surface.test.ts`: `commit_translated_then_show_original_restores_outerHTML_byte_for_byte` | |
| P4 | The screen first, then the next one; far text waits for the scroll | `page-translation.test.ts`: `first_toggle_translates_visible_blocks_before_next_screen_blocks`, `far_blocks_dropped_from_the_queue_are_never_sent` | `pnpm bench` gives the times |
| P5 | Main text first and alone, menus last | `page-translation.test.ts`: `first_request_takes_main_text_before_visible_menus`, `menus_wait_until_no_text_is_queued_then_use_the_free_places`; `general-roles.test.ts`: `without_landmarks_the_element_that_holds_most_of_the_text_is_the_main_one` | |
| P6 | Own reading rules for GitHub, Wikipedia, Stack Overflow, Reddit, Hacker News, MDN and npm | `site-text-rules.test.ts`: `%s_reads_its_main_text_first_and_leaves_its_menus`, `%s_is_still_translated_when_its_rule_finds_nothing` | Open one page of each site: the sites change, the saved pages do not |
| P7 | Double click translates again and overwrites the cache | `dot-view.test.ts`: `two_clicks_in_a_row_reach_the_double_handler`; `page-translation.test.ts`: `retranslate_sends_refresh_policy_and_resends_all_ranked_blocks`; `translate-batch.use-case.test.ts`: `refresh_policy_ignores_cached_value_and_overwrites_it` | |
| P8 | A translated text comes back from the cache on the next visit | `translate-batch.use-case.test.ts`: `cache_hit_returns_cached_markup_and_makes_no_provider_call`; `storage-translation-cache.test.ts`: `set_then_get_roundtrip` | |
| P9 | Each passage shows as soon as its line ends | `translate-batch.use-case.test.ts`: `segments_are_emitted_as_soon_as_the_next_numbered_line_streams_in` | |
| P10 | A long plain paragraph fills in word by word; the original comes back if it stops | `translate-batch.use-case.test.ts`: `long_plain_text_is_drafted_word_by_word_with_the_rest_of_the_original`; `page-translation.test.ts`: `draft_withdrawn_failed_or_cancelled_gives_the_original_back` | Watch one long paragraph: no jump, no flicker |
| P11 | No word by word with reduced motion, nor where a screen reader announces changes | `dom-page-surface.test.ts`: `drafts_stay_out_of_announced_regions_and_of_pages_with_reduced_motion` | |
| P12 | Links, bold text, notes and inline code stay in place | `dom-page-surface.test.ts`: `segments_are_lighter_and_the_round_trip_keeps_links_in_place`; `structure-check.test.ts`: `a_lost_link_is_put_back_on_its_translated_words` | |
| P13 | A link the model lost is asked again alone, after the text shows | `translate-batch.use-case.test.ts`: `the_text_is_shown_before_its_links_are_repaired`, `a_lost_link_costs_one_short_request_and_the_text_does_not_change` | |
| P14 | Code stays as it is, its comments are translated | `dom-page-surface.test.ts`: `protected_nodes_are_byte_identical_after_translation_and_after_toggle_back`, `highlighted_comment_text_is_translated_with_its_marker_kept` | |
| P15 | Addresses and text marked `translate="no"` or `notranslate` stay as they are | `block-reader.test.ts`: `translate_no_and_notranslate_are_excluded`, `link_whose_text_is_a_url_is_an_atom_and_ordinary_link_is_a_group` | |
| P16 | Text with nothing to translate (versions, file names, dates) is never sent | `page-translation.test.ts`: `text_with_nothing_to_translate_is_neither_sent_nor_counted_nor_missing`; `nothing-to-translate.test.ts`: `leaves_alone` | |
| P17 | Text already in your language is never sent | `page-translation.test.ts`: `mixed_page_sends_only_non_target_blocks`, `page_already_in_target_language_makes_zero_translator_calls_and_ends_translated` | |
| P18 | Text the page adds or rewrites later is translated | `block-watcher.test.ts`: `watcher_reports_blocks_added_after_start`; `dom-page-surface.test.ts`: `reverted_block_returns_to_its_original_and_can_be_translated_again`; `page-translation.test.ts`: `blocks_discovered_after_translation_are_translated_without_a_new_toggle` | |
| P19 | A clock or a counter does not ask the model at each tick | `block-watcher.test.ts`: `a_number_alone_in_its_element_changes_without_a_new_translation`; `page-labels.test.ts`: `a_title_that_changes_every_second_is_not_sent_each_time` | |
| P20 | A page changed without a reload is translated with its own title | `page-translation.test.ts`: `blocks_after_a_client_side_navigation_carry_the_new_brief_and_source` | |
| P21 | Text inside open web components (shadow DOM) is translated and restored | `shadow-dom.test.ts`: `the_original_comes_back_exactly`, `a_component_added_later_is_read_then_followed` | |
| P22 | Scrolling panels are translated ahead of the scroll | `block-watcher.test.ts`: `covers_panels_without_stacking_on_the_page_margin` | `pnpm bench`, page `panel` |
| P23 | Tab title, field hints and `<input>` buttons are translated, then restored | `page-labels.test.ts`: `title_placeholders_and_input_buttons_are_translated_then_restored_exactly` | |
| P24 | What you type and what a form sends are never read nor changed | `page-labels.test.ts`: `what_the_visitor_typed_and_what_the_form_sends_are_never_read_nor_changed`; `block-reader.test.ts`: `the_hidden_copy_of_a_field_is_never_read` | |
| P25 | A title or a hint that the site rewrites wins over the translation | `page-labels.test.ts`: `a_title_changed_by_the_site_wins_and_is_never_replaced_by_an_old_one`, `a_site_that_keeps_writing_its_own_title_back_is_left_alone` | |
| P26 | Bilingual view: the original above its translation, for running text only | `original-copies.test.ts`: `the_original_stands_above_its_translation_with_its_links_and_both_languages_named`, `only_running_text_is_doubled` | Look at one article: spacing and dimming |
| P27 | Leaving the bilingual view restores the page, with no request | `original-copies.test.ts`: `leaving_the_view_gives_the_page_back_exactly_even_when_a_link_was_lost_or_moved`, `changing_the_view_reuses_the_translations_already_shown` | |
| P28 | Hold a chosen key over one paragraph to translate it alone; again to restore it | `content.test.ts`: `holding_the_chosen_key_translates_the_pointed_passage_alone_and_again_restores_it`; `passage-hold.test.ts`: `a_short_press_does_nothing`, `a_field_being_typed_in_keeps_its_keys` | |
| P29 | The rest of the menus can be translated on demand, on this page only | `page-translation.test.ts`: `asking_for_the_menus_translates_them_on_this_page_only` | |
| P30 | A passing failure is tried again and the page goes on | `page-translation.test.ts`: `outage_of_three_seconds_ends_with_every_block_translated`, `bad_block_does_not_take_its_seven_neighbours_along` | |
| P31 | Passages left out are counted and can be tried again alone | `page-translation.test.ts`: `retry_sends_only_the_blocks_left_in_the_original`; `page-control.test.ts`: `a_page_with_missing_passages_says_so_and_can_retry_them_from_the_note_or_the_panel` | |
| P32 | A site can translate on its own as soon as it opens | `registrations.test.ts`: `site_rule_registers_the_page_script_for_its_origin_only_when_granted`; `page-rules.test.ts`: `auto_translate_requires_consent` | Add a site, then open it in a new tab |
| P33 | An update of the extension gives open pages back in the original | `content.test.ts`: `an_updated_extension_gives_the_page_back_as_the_site_wrote_it` | |
| P34 | Glossary: a term is kept or forced, everywhere or on one site and its subdomains; the site wins | `glossary.test.ts` (engine): `the_entry_of_a_site_wins_over_the_one_for_every_site`, `finds_a_term_in_the_plural_in_any_case_and_across_tags`, `ignores_a_term_inside_another_word_or_a_longer_term` | |
| P35 | A change of the glossary asks again only the passages that hold the term | `translate-batch.use-case.test.ts`: `a_glossary_term_asks_again_only_the_segments_that_hold_it` | Add a term on a translated page |
| P36 | A short text goes with the title of its section and the sentence before it | `page-translation.test.ts`: `a_short_request_carries_its_section_and_previous_sentence_a_long_one_does_not` | `pnpm quality:report` |
| P37 | A passage in another language than the page is read in its own | `page-translation.test.ts`: `a_block_in_another_language_than_the_page_is_sent_with_its_own_language` | |

## The dot

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| D1 | A click translates at once, with no delay for the double click | `click-classifier.test.ts`: `single_click_fires_immediately` | |
| D2 | Drag it to any height on either edge; every tab follows | `dot-view.test.ts`: `dragging_moves_the_dot_to_any_height_on_either_edge_and_reports_its_place_once`, `a_place_from_another_tab_waits_for_the_end_of_the_drag` | |
| D3 | `Tab`, `Enter` and the arrows do the same from the keyboard | `dot-view.test.ts`: `keyboard_activation_toggles_exactly_once`, `arrow_keys_move_the_dot_and_save_its_last_place_only` | |
| D4 | It tells 6 states apart: original, translating with progress, translated, in part, failed, unavailable | `dot-state.test.ts`: `each_state_has_its_own_status_and_name`; `dot-view.test.ts`: `the_name_carries_the_state_and_the_ring_the_progress` | Compare the 6 with the legend in **Sites** |
| D5 | Right click, the context menu key or a long press opens its panel | `dot-view.test.ts`: `a_long_press_opens_the_menu_without_clicking`; `content.test.ts`: `a_new_mode_translates_the_shown_page_again_and_an_original_one_when_asked` | |
| D6 | On a failure, a click opens a note with the cause and the fix | `page-control.test.ts`: `a_click_on_a_failed_page_shows_the_remedy_instead_of_toggling`, `escape_closes_the_note_and_gives_the_focus_back`; `content.test.ts`: `a_page_asked_from_the_toolbar_says_why_it_failed` | |
| D7 | It hides while a video is in fullscreen | `page-control.test.ts`: `the_control_hides_only_while_a_video_is_fullscreen` | |
| D8 | Hidden on a site, it says once how to translate without it | `page-control.test.ts`: `the_shortcut_reminder_shows_once_the_dot_is_hidden`; `page-rules.test.ts`: `hide_rule_applies_to_its_origin_only` | |
| D9 | It reads well on dark and light pages | `page-ground.test.ts`: `tells_dark_from_light_in_every_color_format_the_browser_reports` | Open one dark and one light page |
| D10 | Reaching for it loads the model early | `dot-view.test.ts`: `only_a_pointer_that_stays_or_the_focus_reaches_the_dot`; `model-keeper.test.ts`: `reaching_loads_an_absent_model_once_and_for_one_minute_only` | `ollama ps` after a hover |
| D11 | The styles of the site do not reach the dot nor its panels, and a strict security policy does not break them | `shadow-css.test.ts`: `sizes_do_not_follow_the_root_font_size_of_the_page` | Open `strict-csp.html` from the fixtures |

## The panel of the dot

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| Q1 | It loads only when first opened | `panel.test.ts`: `the_panels_load_once_when_one_opens_and_it_shows_the_latest_state` | |
| Q2 | It names the language of the page | Real browser only | Open it on a page in English, then on one that declares no language |
| Q3 | **Translate to** changes this page only and keeps the default | `content.test.ts`: `a_language_chosen_in_the_panel_is_for_this_page_and_leaves_the_default` | |
| Q4 | The list holds your language, English, French and the ones you use most | `recent-targets.test.ts`: `menu_lists_target_english_french_then_the_six_most_used` | |
| Q5 | **View**: translation, bilingual or original, kept for the next pages | `content.test.ts`: `the_view_is_kept_for_the_next_pages_and_changing_it_asks_the_model_nothing`; `quick-panel.test.ts`: `the_bilingual_view_is_offered_where_it_works_and_shown_as_the_one_in_use` | |
| Q6 | **Translate the menus too** shows only when some were left | `quick-panel.test.ts`: `the_menus_left_out_can_be_translated_only_when_there_are_some` | |
| Q7 | **Mode**: Fast or Quality, and the page is translated again | `content.test.ts`: `a_mode_that_is_not_installed_is_said_until_the_panel_opens_again`, `a_new_mode_translates_the_shown_page_again_and_an_original_one_when_asked`; `choose-mode.use-case.test.ts`: `only_the_page_that_asked_takes_the_new_model_as_its_own_change` | |
| Q8 | A mode whose model is missing changes nothing and gives the command | `choose-mode.use-case.test.ts`: `a_mode_whose_model_is_missing_changes_nothing_and_says_so`; `quick-panel.test.ts`: `a_missing_model_gives_the_command_whether_it_was_asked_or_in_use` | |
| Q9 | Another model or server is named, never replaced on its own | `quick-panel.test.ts`: `the_modes_are_for_ollama_and_another_model_is_named_instead` | |
| Q10 | **Always translate this site**: at once, or through the settings when Chrome must ask | `auto-translate-site.use-case.test.ts`: `a_site_already_open_to_lambe_is_translated_from_now_on_without_the_settings`, `a_site_that_still_needs_an_access_or_the_consent_goes_through_the_settings`; `content.test.ts`: `a_site_translated_on_its_own_stops_from_the_panel_and_keeps_its_other_rule` | |
| Q11 | **Hide the dot here** | `content.test.ts`: `a_site_hidden_from_the_panel_hides_the_dot_and_keeps_its_other_rule` | |
| Q12 | **Settings** and **More languages…** open the settings on the right section | `worker-messages.test.ts`: `sites_request_keeps_the_encoded_origin_in_the_hash`; `section-model.test.ts`: `hash_selects_the_section` | Click both |
| Q13 | On a failure it opens on the cause and the fix | `page-control.test.ts`: `a_failure_shows_in_the_open_panel_instead_of_a_note_over_it` | |
| Q14 | `Tab` stays in it; `Esc` or a click elsewhere closes it | `quick-panel.test.ts`: `tab_stays_in_the_panel_and_escape_gives_the_focus_back_to_the_dot`, `a_click_on_the_page_closes_it_and_a_click_inside_does_not` | |

## A selection and what you type

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| S1 | The right click menu translates the selection in a card, and leaves the page alone | `background.test.ts`: `the_icon_both_shortcuts_and_the_menu_each_send_their_request_to_the_tab`; `content.test.ts`: `a_selection_that_failed_is_translated_from_the_retry_of_its_card`, `a_selection_asked_from_the_menu_is_translated_in_a_card_and_leaves_the_page_alone` | The menu line itself shows only in a real browser |
| S2 | `Alt+Shift+L` does the same | `background.test.ts`: `the_icon_both_shortcuts_and_the_menu_each_send_their_request_to_the_tab` | |
| S3 | Several paragraphs keep their line breaks, and the text shows as it is written | `selection.module.test.ts`: `paragraphs_are_translated_together_and_keep_their_line_breaks`, `the_text_shows_while_the_model_writes_it` | |
| S4 | **Copy** puts the translation in the clipboard, even when the site refuses it | Real browser only | Copy from a normal page, then from a page served over `http` |
| S5 | **Replace** shows only where the text can be written | `selection-card.test.ts`: `replace_is_offered_only_where_the_text_can_be_written`; `selected-text.test.ts`: `text_of_a_field_can_be_replaced_unless_the_field_is_locked` | |
| S6 | The card stays on the screen, beside the text | `card-place.test.ts`: `it_opens_under_the_text_and_stays_inside_a_narrow_screen`, `it_opens_above_a_text_at_the_foot_of_the_screen` | |
| S7 | `Esc` or a click elsewhere closes it, and stops the request | `selection-card.test.ts`: `escape_closes_the_card_and_not_what_is_behind_it`; `selection.module.test.ts`: `a_cancelled_selection_stops_its_request_and_says_nothing_more` | |
| S8 | With nothing selected in a field, `Alt+Shift+L` replaces all you typed | `content.test.ts`: `the_shortcut_in_a_field_writes_the_translation_and_leaves_the_caret_there` | |
| S9 | `Ctrl+Z` brings your text back | Real browser only | Undo in a text area, then in a rich editor |
| S10 | It writes in the language of the page, or in yours when the text is already in it | `choose-writing-direction.use-case.test.ts`: `into_the_language_of_the_page`, `into_the_reading_language_when_already_in_the_one_of_the_page`, `a_text_too_short_to_recognize_is_taken_as_the_reading_language` | |
| S11 | Line breaks, lists, code, links, mentions and emoji codes are kept | `typed-lines.test.ts`: `keeps_line_breaks_quotes_lists_and_code_blocks`, `keeps_code_links_and_mentions` | |
| S12 | It never writes over what you typed meanwhile, nor cuts a text too long for the field | `typed-text.test.ts`: `what_was_typed_meanwhile_is_never_written_over`, `a_translation_longer_than_the_field_allows_is_not_cut`; `content.test.ts`: `a_field_changed_or_closed_while_waiting_keeps_what_was_typed` | |
| S13 | A plain rich editor is written over; one that would lose formatting only offers to copy | `typed-text.test.ts`: `an_editor_without_formatting_is_written_over`, `an_editor_is_replaced_only_when_nothing_would_be_lost` | Try a GitHub comment and one ProseMirror editor |
| S14 | If you moved to another field, the card waits for **Replace** | Real browser only | Press the shortcut, then click another field at once |
| S15 | Passwords, one time codes and payment fields are never read | `typed-text.test.ts`: `a_secret_is_never_read`; `selected-text.test.ts`: `a_password_is_never_read_even_when_the_site_shows_it` | |
| S16 | Email, phone and address fields are left alone | `typed-text.test.ts`: `a_field_that_holds_no_prose_is_left_alone` | |
| S17 | Code editors such as Monaco are left alone | Real browser only | Press the shortcut in the Monaco playground: nothing changes |

## YouTube captions

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| Y1 | A button left of the subtitles button, back after YouTube redraws its controls | `player-button.test.ts`: `button_sits_right_before_cc`, `button_comes_back_after_controls_rebuild` | Open one real video |
| Y2 | A click shows the translated captions and hides the native ones; again restores them | `captions.module.test.ts`: `toggle_off_restores_native_captions_and_cc_state`, `toggle_on_again_is_instant_and_sends_nothing`; `youtube-player-surface.test.ts`: `leaving_the_page_never_leaves_youtube_with_the_captions_lambe_turned_on` | |
| Y3 | Turning the subtitles off in the player turns Lambë off | `captions.module.test.ts`: `user_turning_cc_off_turns_lambe_off` | |
| Y4 | It reads the track the player loads, with no request of its own | `timedtext-hook.test.ts`: `xhr_timedtext_response_is_emitted_unchanged`, `fetch_timedtext_response_is_emitted_and_the_page_still_reads_the_body` | YouTube can change its player: check one manual and one automatic track |
| Y5 | It translates just ahead of the playhead, and follows a seek | `captions.module.test.ts`: `only_the_window_ahead_is_translated_until_the_whole_video_is_asked_for`, `seek_forward_aborts_far_requests_and_starts_at_the_new_playhead` | |
| Y6 | The next video follows without a reload | `captions.module.test.ts`: `activation_is_sticky_across_navigation`, `navigation_aborts_in_flight_and_drops_late_outcomes`; `youtube-player-surface.test.ts`: `the_player_resetting_cc_between_two_videos_is_not_the_user_turning_it_off` | |
| Y7 | A track in your language is shown as is, with no request | `captions.module.test.ts`: `target_language_track_costs_zero_calls` | |
| Y8 | Captions cut in pieces are translated by whole sentence | `captions.module.test.ts`: `sentence_over_several_cues_is_sent_once_and_shown_as_whole_captions`; `segmentation.test.ts`: `unpunctuated_monologue_never_exceeds_twenty_words` | `pnpm captions:report` |
| Y9 | At most 2 lines of 42 characters, long enough to read | `caption-layout.test.ts`: `a_long_sentence_is_cut_at_its_punctuation_then_at_its_phrases`, `a_caption_lasts_from_five_sixths_of_a_second_to_seven_seconds`; `caption-slots.test.ts`: `a_gap_under_half_a_second_is_closed` | |
| Y10 | French spacing before `?`, `!` and `:` | `caption-typography.test.ts`: `french_marks_get_a_space_that_never_breaks` | |
| Y11 | A line too fast to read is shortened without losing a fact | `captions.module.test.ts`: `lines_too_fast_are_asked_again_once_in_batches_with_their_draft`, `short_text_that_loses_a_fact_is_not_shown` | |
| Y12 | Names and terms stay the same through a video | `captions.module.test.ts`: `requests_carry_the_known_translation_of_their_terms_within_the_same_video`; `video-terms.test.ts`: `instructions_hidden_in_the_title_or_description_never_go_through` | |
| Y13 | The original line shows while its translation is late | `captions.module.test.ts`: `pending_and_failed_sentences_show_their_original`; `caption-overlay.test.ts`: `a_late_translation_takes_the_place_of_the_original_line` | |
| Y14 | The captions hide during an ad and come back after it | `caption-overlay.test.ts`: `overlay_is_hidden_while_an_ad_shows`; `captions.module.test.ts`: `an_ad_suspends_the_wait_and_the_track_is_asked_again_after_it` | |
| Y15 | The captions move out of the way of the controls | `caption-overlay.test.ts`: `overlay_lifts_when_controls_show`, `overlay_clears_the_fullscreen_quick_actions` | Default view, theater mode, fullscreen |
| Y16 | Right click or the arrow opens the caption settings | `player-button.test.ts`: `right_click_and_the_arrow_open_the_style_without_toggling` | |
| Y17 | Text size (4 steps) and background (5 steps) are kept | `youtube.test.ts`: `a_background_and_a_channel_chosen_in_the_player_are_kept`; `caption-panel.test.ts`: `it_opens_in_the_player_on_the_current_style_and_reports_a_choice` | |
| Y18 | Drag the captions anywhere; double click puts them back | `caption-mover.test.ts`: `a_drag_saves_the_place_as_a_share_of_the_player_and_plays_nothing`, `a_double_click_puts_them_back_without_fullscreen` | |
| Y19 | The panel moves them with the arrows and has a **Reset** | `caption-panel.test.ts`: `the_captions_move_with_its_arrows_by_click_or_by_key`, `the_way_back_shows_only_once_the_captions_have_moved` | |
| Y20 | `P`, `R` and `N`: previous, replay and next sentence | `sentence-keys.test.ts`: `each_key_asks_for_its_sentence_with_or_without_caps_lock`, `typing_and_menus_keep_their_keys`; `sentence-jump.test.ts`: `previous_leaves_the_sentence_even_when_it_has_just_started` | |
| Y21 | Start on their own: **Always**, or **This channel** | `autostart.test.ts`: `a_channel_rule_starts_the_videos_of_that_channel_only`, `it_waits_for_the_end_of_an_ad`; `youtube.test.ts`: `the_panel_offers_the_channel_of_the_video_open_now`, `a_background_and_a_channel_chosen_in_the_player_are_kept` | |
| Y22 | Turned off on a video, they stay off for that video | `autostart.test.ts`: `a_stop_by_the_user_holds_for_that_video_only` | |
| Y23 | Transcript: every sentence with its minute, a click goes to it | `transcript-panel.test.ts`: `a_sentence_shows_its_minute_and_a_click_goes_to_it` | |
| Y24 | The spoken sentence is lit and followed until you scroll | `transcript-panel.test.ts`: `the_spoken_sentence_is_followed_until_the_reader_scrolls_away` | |
| Y25 | The search ignores accents and case | `transcript-search.test.ts`: `accents_case_ligatures_and_special_spaces_are_ignored`; `transcript-panel.test.ts`: `the_search_keeps_the_matching_sentences_and_says_when_there_is_none` | |
| Y26 | The arrows, `Page Up`, `Page Down`, `Home`, `End`, `Enter` and `Esc` work in it | `transcript-panel.test.ts`: `the_arrows_walk_the_sentences_and_only_the_other_keys_reach_youtube` | |
| Y27 | It goes beside, inside or below the video, or is not offered when there is no room | `transcript-dock.test.ts`: `the_transcript_goes_where_the_video_leaves_room` | Default view, theater mode, narrow window |
| Y28 | **Translate the whole video**, with progress and a stop that keeps what is done | `transcript-panel.test.ts`: `the_whole_video_is_translated_only_on_demand_with_a_way_to_stop`; `captions.module.test.ts`: `stopping_the_whole_video_keeps_what_is_done_and_the_window_ahead` | |
| Y29 | **SRT** and **VTT** download, named after the video | `caption-file.test.ts`: `srt_numbers_the_captions_in_order_with_their_breaks`, `vtt_has_its_header_and_escapes_what_it_would_read_as_markup`; `transcript-panel.test.ts`: `a_complete_transcript_downloads_at_once` | Save one file and open it in VLC |
| Y30 | An incomplete download says what is missing first | `transcript-panel.test.ts`: `an_incomplete_download_says_what_is_missing_and_offers_to_finish_first` | |
| Y31 | Shorts, and the next one | `youtube-player-surface.test.ts`: `a_short_is_read_and_captioned_through_the_player_it_shows`; `player-button.test.ts`: `button_follows_the_player_from_one_short_to_the_next` | Scroll 3 Shorts |
| Y32 | Players embedded in other sites | `registrations.test.ts`: `embedded_players_are_reached_in_every_frame_and_nocookie_only_once_granted`; `player-button.test.ts`: `button_sits_before_the_captions_button_of_an_embedded_player` | One page with an embedded video |
| Y33 | A failure shows on the player with the button that fixes it | `failure-notice.test.ts`: `each_failure_offers_the_action_that_fixes_it`, `a_failure_is_announced_and_leaves_when_the_captions_resume` | |

## Settings

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| O1 | 8 sections, each with its own address | `app.test.tsx`: `every_section_is_reachable_from_the_navigation`, `the_hash_opens_its_section_and_marks_it_current` | 390, 768 and 1440 px, light and dark |
| O2 | English and French | `catalog.test.ts`: `fr_has_exactly_the_keys_of_en`, `placeholders_match_between_en_and_fr` | |
| O3 | A change applies to every open tab | `options-context.test.tsx`: `reflects_changes_made_in_another_context`; `page-rules.test.ts`: `target_change_applies_to_the_next_translation_without_reload` | |
| O4 | **Provider**: address and model, kept only once saved | `saved-choices.test.tsx`: `the_address_and_the_model_are_kept_only_once_saved` | |
| O5 | API key kept apart, sent only to its own server | `options-kit.test.ts`: `api_key_is_saved_to_secrets_not_to_settings`, `editing_the_base_url_to_another_origin_never_sends_the_stored_key`; `worker-host.test.ts`: `key_saved_for_one_origin_is_never_sent_to_another` | |
| O6 | Chrome is asked for a server outside the computer; a refusal keeps the old one | `options-kit.test.ts`: `saving_a_non_local_base_url_requests_its_origin_first`, `denied_origin_prompt_keeps_the_old_provider` | |
| O7 | The connection test lists the models and explains each failure | `options-kit.test.ts`: `test_connection_lists_models_and_flags_a_missing_one`; `connection-view.test.ts`: `forbidden_origin_returns_fixes_for_the_three_systems_with_the_runtime_id`; `provider-connection.test.tsx`: `a_stopped_server_shows_the_command_that_starts_it` | |
| O8 | It says when Ollama answers one request at a time | `reply-queue.test.ts`: `a_server_that_starts_a_reply_only_after_the_other_ended_answers_one_by_one`; `provider-connection.test.tsx`: `a_server_that_answers_one_by_one_stays_connected_and_shows_the_command` | |
| O9 | **Mode** gives the install command of a missing model | `provider-mode.test.tsx`: `a_mode_whose_model_is_missing_gives_the_command_that_installs_it`, `another_model_leaves_both_modes_unchosen`; `command-line.test.tsx`: `a_copied_command_says_so`, `a_refused_copy_says_so_and_selects_the_command` | |
| O10 | **Translation**: the target language, by default the one of the browser | `saved-choices.test.tsx`: `the_language_picked_in_the_list_is_kept`; `settings.test.ts`: `defaults_follow_the_browser_ui_language` | |
| O11 | The language list can be searched, accents or not | `languages.test.ts`: `search_ignores_case_and_diacritics` | |
| O12 | The bilingual view | `saved-choices.test.tsx`: `the_bilingual_view_is_kept_when_turned_on_then_off` | |
| O13 | **Sites**: the dot on every site, after Chrome agrees | `show-dot-everywhere.use-case.test.ts`: `bubble_everywhere_is_saved_only_after_the_grant`, `denied_grant_leaves_the_setting_off` | |
| O14 | Turning it off gives back only the access nothing else needs | `show-dot-everywhere.use-case.test.ts`: `turning_it_off_keeps_origins_a_site_rule_still_needs`, `turning_it_off_keeps_the_access_a_remote_provider_needs` | |
| O15 | Add or remove a site and its 2 rules | `site-rows.test.ts`: `pending_origin_from_the_menu_is_prefilled`; `change-site-rule.use-case.test.ts`: `removing_the_last_flag_removes_the_rule_and_its_permission` | Add a site by hand, with a wrong address first |
| O16 | A permission taken back in Chrome is said, with a way to grant it again | `access-state.test.ts`: `revoked_permission_is_reported_not_hidden` | |
| O17 | **YouTube** on or off, and the embedded videos to allow | `switch-youtube-captions.use-case.test.ts`: `enabling_requests_the_youtube_origin_then_saves`; `allow-youtube-embeds.use-case.test.ts`: `someone_who_only_opened_youtube_is_offered_the_embedded_videos_without_losing_captions` | |
| O18 | Caption size and background, with a preview | `saved-choices.test.tsx`: `the_size_and_the_background_of_the_captions_are_kept_together` | Look at the preview |
| O19 | The channels that start on their own can be searched and removed | `channel-list.test.tsx`: `removing_a_channel_keeps_the_others_and_moves_the_focus_to_the_next`; `channel-list-model.test.ts`: `search_ignores_case_and_accents` | |
| O20 | **Prompt**: your guidelines, and a reset | `saved-choices.test.tsx`: `guidelines_are_kept_once_saved_and_leave_with_the_reset`; `translate-batch.use-case.test.ts`: `custom_guidelines_change_only_their_own_keys` | |
| O21 | **Cache**: its size, and a button that empties it after a confirmation | `saved-choices.test.tsx`: `the_cache_is_emptied_after_a_confirmation_and_shows_it`; `storage-translation-cache.test.ts`: `clear_keeps_settings_and_secrets` | |
| O22 | **Shortcut**: the keys in use, or "Not set" | `shortcut.test.ts`: `reads_the_binding_of_the_toggle_command`, `unset_binding_reads_as_empty` | |
| O23 | **Change the shortcuts** opens the page of Chrome | Real browser only | Click it |
| O24 | The key to hold over one paragraph | `saved-choices.test.tsx`: `the_key_for_one_paragraph_is_kept` | |
| O25 | **Privacy and about**: withdraw the consent after a confirmation | `saved-choices.test.tsx`: `the_consent_is_withdrawn_after_a_confirmation` | |
| O26 | Settings that cannot be read are left alone until you reset them | `saved-choices.test.tsx`: `settings_that_cannot_be_read_are_replaced_only_when_asked`; `settings-store.test.ts`: `invalid_stored_settings_are_reported_not_dropped`, `settings_from_a_newer_version_are_not_overwritten` | |
| O27 | Settings of older versions still load | `released-settings.test.ts`: `settings_saved_by_0_1_0_load_with_the_defaults_of_what_came_later`, `settings_saved_by_0_1_5_load_as_they_were_written`, `settings_saved_before_the_glossary_keep_every_choice`; `settings-store.test.ts`: `settings_saved_before_the_caption_choices_existed_keep_loading`; `dot-place.test.ts`: `settings_saved_before_the_dot_could_move_still_load` | |
| O28 | **Glossary**: add a term, for every site or one, and remove it | `glossary-group.test.tsx`: `adds_a_term_for_a_site_then_removes_it`; `glossary.test.ts` (settings): `adding_a_term_again_replaces_it_for_its_site_only` | |
| O29 | Two settings changed at the same moment, from two tabs for example, are both kept | `background.test.ts`: `two_tabs_that_save_at_the_same_moment_both_keep_their_setting`; `settings-store.test.ts`: `two_settings_written_at_the_same_moment_are_both_kept` | |

## Providers and the memory of the model

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| M1 | Ollama, with its own API | `ollama-provider.test.ts`: `posts_native_chat_payload_with_num_ctx_and_zero_temperature`, `lists_models_from_api_tags` | |
| M2 | Any OpenAI-compatible server, with or without `/v1` and a key | `openai-compatible-provider.test.ts`: `streams_sse_deltas_and_finishes_on_done`, `base_url_with_v1_suffix_is_not_doubled`, `sends_bearer_key_only_when_configured` | |
| M3 | It uses the parallel slots it finds, up to 8, shared by every tab | `adaptive-concurrency-provider.test.ts`: `auto_concurrency_rises_when_streams_interleave`, `auto_concurrency_stays_at_one_when_streams_serialize`; `port-batch-translator.test.ts`: `concurrency_learned_by_the_worker_is_known_as_soon_as_the_port_opens` | |
| M4 | A reply cut, spilled or miscounted is never cached nor shown on the wrong passage | `translate-batch.use-case.test.ts`: `reply_that_repeats_a_number_is_retried_whole_and_never_cached`, `cut_batch_keeps_the_whole_segments_and_asks_only_for_the_cut_and_missing_ones` | |
| M5 | Prompts made for TranslateGemma, and for any other model | `translategemma-prompt.test.ts`: `uses_model_card_wording`; `instruction-prompt.test.ts`: `produces_system_then_user` | `pnpm quality:report` for the quality |
| M6 | The model leaves the memory about 1 minute after the last page or video | `model-keeper.test.ts`: `only_the_last_closed_tab_gives_the_model_one_minute`, `a_tab_back_within_the_minute_keeps_the_model_even_after_the_worker_died` | `ollama ps` 1 minute after closing the tab |
| M7 | A model that another program uses is left alone | `model-keeper.test.ts`: `a_model_%s_is_left_alone` | |
| M8 | Changing the model unloads the old one | `model-keeper.test.ts`: `changing_the_model_unloads_the_old_one_while_tabs_stay_open`, `the_old_model_finishes_its_request_before_it_is_unloaded` | |
| M9 | A failure on YouTube frees the model until a new try | `youtube.test.ts`: `a_failure_frees_the_model_until_a_new_try_really_starts` | |

## Errors

Each one has a message in both languages (`catalog.test.ts`: `every_error_code_has_a_message`) that shows no address nor technical value.

| # | Error | Proof | Real browser |
| --- | --- | --- | --- |
| E1 | `PROVIDER_UNREACHABLE`: the server does not answer | `ollama-provider.test.ts`: `maps_connection_refused_to_PROVIDER_UNREACHABLE`; `page-translation.test.ts`: `unreachable_server_ends_the_last_chances_with_its_error` | |
| E2 | `PROVIDER_FORBIDDEN_ORIGIN`: Ollama refuses the extension | `ollama-provider.test.ts`: `maps_403_to_PROVIDER_FORBIDDEN_ORIGIN_with_the_origin`, `does_not_retry_on_403` | |
| E3 | `PROVIDER_UNAUTHORIZED`: the key is refused | `openai-compatible-provider.test.ts`: `401_maps_to_provider_unauthorized` | |
| E4 | `PROVIDER_MODEL_MISSING`: the model is not installed | `ollama-provider.test.ts`: `maps_404_to_PROVIDER_MODEL_MISSING`; `page-control.test.ts`: `a_missing_model_offers_the_settings_first_then_a_retry` | |
| E5 | `PROVIDER_BAD_RESPONSE`: an answer that makes no sense | `ollama-provider.test.ts`: `maps_garbage_body_to_PROVIDER_BAD_RESPONSE` | |
| E6 | `PROVIDER_RATE_LIMITED`: waits as long as the server says | `openai-compatible-provider.test.ts`: `429_maps_to_rate_limited_with_the_retry_after_delay`; `request-pump.test.ts`: `rate_limit_waits_the_advised_delay_and_never_gives_up_on_the_batch` | |
| E7 | `PROVIDER_TIMEOUT`: only when no text comes any more | `ollama-provider.test.ts`: `times_out_a_hanging_request`, `idle_timeout_resets_on_every_chunk` | |
| E8 | `REQUEST_CANCELLED`: says nothing, and the text can be asked again | `page-translation.test.ts`: `cancelled_request_without_a_toggle_requeues_its_blocks_instead_of_failing` | |
| E9 | `NO_CAPTIONS`: the video has none | `captions.module.test.ts`: `no_track_within_the_wait_reports_no_captions_until_one_arrives` | |
| E10 | `LIVE_VIDEO`: said without asking the model | `captions.module.test.ts`: `a_live_video_is_refused_without_asking_anything_and_the_next_one_is_translated` | Open one live video |
| E11 | `CAPTIONS_REFUSED`: YouTube sent an empty track | `captions.module.test.ts`: `an_empty_reply_makes_the_player_load_the_track_again` | |
| E12 | `CAPTIONS_RATE_LIMITED`: YouTube asks to wait | `captions.module.test.ts`: `a_rate_limit_is_retried_three_times_spaced_then_reported` | |
| E13 | `CONSENT_REQUIRED`: nothing leaves before you agree | `worker-host.test.ts`: `translate_before_consent_never_calls_the_provider`; `page-actions.test.ts`: `without_consent_the_dot_opens_the_settings_and_translates_nothing` | |
| E14 | A `!` on the icon for 3 seconds on a closed page | `activate-tab.use-case.test.ts`: `restricted_page_reports_instead_of_throwing` | Press the icon on `chrome://extensions` |
| E15 | `SETTINGS_INVALID`: the defaults are used, and it says so | `onboarding.test.tsx`: `consent_that_cannot_be_saved_says_why` | |
| E16 | `SETTINGS_FROM_NEWER_VERSION`: the same, after going back to an old version | `settings-store.test.ts`: `settings_from_a_newer_version_are_not_overwritten` | |
| E17 | `UNKNOWN`: any other error gets a plain message | `render-error.test.ts`: `unknown_code_uses_the_generic_message` | |

## Install, permissions and privacy

| # | What it does | Proof | Real browser |
| --- | --- | --- | --- |
| A1 | The settings open after the install, not after an update | `background.test.ts`: `the_settings_open_after_the_first_install_and_not_after_an_update` | |
| A2 | The welcome screen explains what is sent and stores your consent | `onboarding.test.tsx`: `consent_click_stores_consent_at_and_hides_the_welcome`, `translation_stays_blocked_until_the_consent_button_is_clicked` | Install it in a new profile |
| A3 | Refusing the access to sites still lets the icon and the shortcut work | `accept-disclosure.use-case.test.ts`: `refused_access_still_records_consent_and_reports_missing_permission` | |
| A4 | Scripts follow the permissions, both ways | `sync-scripts.use-case.test.ts`: `removed_permission_unregisters_its_scripts`, `reconcile_is_idempotent` | Take the access back in `chrome://extensions` |
| A5 | The store listing names every permission, and no other | `listing.test.ts`: `both_listings_cover_every_manifest_permission`, `listings_mention_no_permission_the_manifest_lacks` | |
| A6 | The API key is never logged nor shown in an error | `logger.test.ts`: `a_payload_with_an_api_key_field_is_redacted`; `openai-compatible-provider.test.ts`: `api_key_never_appears_in_error_messages` | |
| A7 | On YouTube, the script in the page never runs text as code | `timedtext-relay.test.ts`: `main_world_modules_never_build_code_from_strings` | |

## Reference figures

Taken on 2026-12-22, before any slimming, without a real model. They are out of date: the line counts, the built sizes (the page scripts shrank since) and the dependency count have changed. Kept as the baseline to compare with.

| Package | Code | Tests | Test helpers | Scripts |
| --- | --- | --- | --- | --- |
| `packages/kernel` | 225 lines, 3 files | 151 lines | 0 | 0 |
| `packages/translation` | 15,835 lines, 140 files | 15,234 lines | 138 lines | 1,122 lines |
| `apps/extension` | 16,973 lines, 239 files | 7,816 lines | 297 lines | 1,542 lines |
| Total | 33,033 lines | 23,201 lines | 435 lines | 2,664 lines |

Counted with `git ls-files <package>/src <package>/entrypoints <package>/scripts | grep -E '\.tsx?$' | xargs cat | wc -l`, split by path: tests are `*.test.ts` and `*.test.tsx`, helpers are the `testing` folders, scripts are the `scripts` folder without its tests.

| Built file | Bytes |
| --- | --- |
| Page script, `content-scripts/content.js` | 252,923 |
| YouTube script, `content-scripts/youtube.js` | 208,081 |
| YouTube reader, `content-scripts/youtube-timedtext.js` | 4,216 |
| Background worker, `background.js` | 177,217 |
| Panels, `panels.js`, loaded when one opens | 656,999 |
| Settings page, script and styles | 735,511 |
| Whole extension | 2,198,400 |

From `pnpm --filter @lambe/extension build`, then `du -sb` on `apps/extension/.output/chrome-mv3`. Dependencies, those of the workspace included: 15 in the extension, 2 in the engine, 0 in the kernel.

To fill in with the real model, on the reference machine:

| Measure | Command | Reference |
| --- | --- | --- |
| First block and full screen, 6 pages | `pnpm bench --ollama http://localhost:11434` | |
| Longest task on the page | the same | |
| Memory of a tab after 30 minutes on a page that keeps changing | Chrome task manager | |
| Quality set | `pnpm quality:report` | |
| Captions | `pnpm captions:report --model translategemma:12b` | |
