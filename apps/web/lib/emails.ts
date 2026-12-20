/**
 * lib/emails.ts
 * Central repository for all transactional email content used by SuperHeroCPR.
 *
 * Every email sent by the system is defined here as a named function that
 * accepts the data it needs and returns { subject, html }. Route files are
 * responsible for fetching data, checking RESEND_API_KEY, and calling Resend.
 * This file has no knowledge of Resend, HTTP, or Supabase.
 *
 * To edit email copy: find the function by name, change the template string.
 * To add a new email: add a new exported function following the same pattern.
 *
 * All functions call wrapEmail() internally so output is always branded.
 * escapeHtml() is a private helper used only within this file to sanitize
 * user-supplied values before inserting them into HTML.
 */

import { wrapEmail, wrapStandaloneEmail } from "@/lib/email";
import { BUSINESS_PHONE } from "@/lib/constants";
import {
  formatClassDate,
  formatClassTime,
  formatClassDateTimeLong,
  formatClassDateTimeShort,
} from "@/lib/business-time";
import type { InvariantSummary } from "@/lib/health-invariants";
import type { CronHealthSummary } from "@/lib/cron-heartbeat";

// ── Private helpers ────────────────────────────────────────────────────────────

/**
 * Escapes HTML special characters to prevent injection in email bodies.
 *
 * Exported because routes that build ad-hoc email HTML (merch orders, roster
 * uploads) need the same escaping; they each used to carry a private copy.
 *
 * @param value - Raw, possibly user-supplied text.
 * @returns The text with &, <, >, " and ' replaced by entities.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ── Return type shared by all email builders ───────────────────────────────────

export interface EmailContent {
  subject: string;
  html: string;
}

// ── 1. Welcome email (new account via public booking flow) ─────────────────────

/**
 * Sent to a newly created customer after they create an account in the booking flow.
 * Triggered by: POST /api/auth/register
 * @param firstName - The customer's first name.
 */
export function welcomeEmail({ firstName }: { firstName: string }): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  return {
    subject: "Welcome to SuperHeroCPR!",
    html: wrapEmail(`
      <h1>Welcome, ${safeFirstName}!</h1>
      <p>Your SuperHeroCPR account has been created successfully.</p>
      <p>You can now book classes, view your certifications, and manage your account at
        <a href="https://superherocpr.com/dashboard">superherocpr.com</a>.
      </p>
      <p>See you in class!</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 2. Rollcall welcome email (new student checked in at class) ────────────────

/**
 * Sent to a student the first time they are confirmed on a session roster via
 * the rollcall check-in flow — not on repeat check-ins.
 * Triggered by: POST /api/rollcall/checkin-by-profile
 * @param firstName - The student's first name.
 */
export function rollcallWelcomeEmail({ firstName }: { firstName: string }): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());

  const content = `
    <style type="text/css">
#outlook a { padding:0; }
.ExternalClass { width:100%; }
.ExternalClass, .ExternalClass p, .ExternalClass span, .ExternalClass font, .ExternalClass td, .ExternalClass div { line-height:100%; }
.es-button { mso-style-priority:100!important; text-decoration:none!important; }
a[x-apple-data-detectors] { color:inherit!important; text-decoration:none!important; font-size:inherit!important; font-family:inherit!important; font-weight:inherit!important; line-height:inherit!important; }
.es-desk-hidden { display:none; float:left; overflow:hidden; width:0; max-height:0; line-height:0; mso-hide:all; }
[data-ogsb] .es-button { border-width:0!important; padding:5px 30px 5px 30px!important; }
@media only screen and (max-width:600px) {
  p, ul li, ol li, a { line-height:150%!important }
  h1 { font-size:30px!important; text-align:center; line-height:120%!important }
  h2 { font-size:26px!important; text-align:center; line-height:120%!important }
  h3 { font-size:20px!important; text-align:center; line-height:120%!important }
  .es-menu td a { font-size:13px!important }
  .es-header-body p, .es-header-body ul li, .es-header-body ol li, .es-header-body a { font-size:16px!important }
  .es-content-body p, .es-content-body ul li, .es-content-body ol li, .es-content-body a { font-size:16px!important }
  .es-footer-body p, .es-footer-body ul li, .es-footer-body ol li, .es-footer-body a { font-size:16px!important }
  .es-infoblock p, .es-infoblock ul li, .es-infoblock ol li, .es-infoblock a { font-size:12px!important }
  *[class="gmail-fix"] { display:none!important }
  .es-m-txt-c, .es-m-txt-c h1, .es-m-txt-c h2, .es-m-txt-c h3 { text-align:center!important }
  .es-m-txt-r, .es-m-txt-r h1, .es-m-txt-r h2, .es-m-txt-r h3 { text-align:right!important }
  .es-m-txt-l, .es-m-txt-l h1, .es-m-txt-l h2, .es-m-txt-l h3 { text-align:left!important }
  .es-m-txt-r img, .es-m-txt-c img, .es-m-txt-l img { display:inline!important }
  .es-button-border { display:block!important }
  .es-btn-fw { border-width:10px 0px!important; text-align:center!important }
  .es-adaptive table, .es-btn-fw, .es-btn-fw-brdr, .es-left, .es-right { width:100%!important }
  .es-content table, .es-header table, .es-footer table, .es-content, .es-footer, .es-header { width:100%!important; max-width:600px!important }
  .es-adapt-td { display:block!important; width:100%!important }
  .adapt-img { width:100%!important; height:auto!important }
  .es-m-p0 { padding:0px!important }
  .es-m-p0r { padding-right:0px!important }
  .es-m-p0l { padding-left:0px!important }
  .es-m-p0t { padding-top:0px!important }
  .es-m-p0b { padding-bottom:0!important }
  .es-m-p20b { padding-bottom:20px!important }
  .es-mobile-hidden, .es-hidden { display:none!important }
  tr.es-desk-hidden, td.es-desk-hidden, table.es-desk-hidden { width:auto!important; overflow:visible!important; float:none!important; max-height:inherit!important; line-height:inherit!important }
  tr.es-desk-hidden { display:table-row!important }
  table.es-desk-hidden { display:table!important }
  td.es-desk-menu-hidden { display:table-cell!important }
  .es-menu td { width:1%!important }
  table.es-table-not-adapt, .esd-block-html table { width:auto!important }
  table.es-social { display:inline-block!important }
  table.es-social td { display:inline-block!important }
  a.es-button, button.es-button { font-size:16px!important; display:block!important; border-width:10px 0px 10px 0px!important }
}
    </style>

    <div class="es-wrapper-color" style="background-color:#FFFFFF">
      <table class="es-wrapper" width="100%" cellspacing="0" cellpadding="0" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;border-spacing:0px;padding:0;Margin:0;width:100%;height:100%;background-repeat:repeat;background-position:center top;background-color:#FFFFFF">
        <tr style="border-collapse:collapse">
          <td valign="top" style="padding:0;Margin:0">
            <!-- Header content removed: copyright, view-in-browser link, logo image and menu removed to rely on global wrapper banner -->

            <!-- Main content from Welcome Hero (brand normalized) -->
            <table class="es-content" cellspacing="0" cellpadding="0" align="center" style="table-layout:fixed !important;width:100%">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table class="es-content-body" cellspacing="0" cellpadding="0" bgcolor="#ffffff" align="center" style="background-color:#FFFFFF;width:600px">
                    <tr>
                      <td align="left" bgcolor="#ffffff" style="padding:0;Margin:0;padding-top:20px;padding-left:20px;padding-right:20px;background-color:#ffffff">
                        <table width="100%" cellspacing="0" cellpadding="0">
                          <tr>
                            <td valign="top" align="center" style="padding:0;Margin:0;width:560px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><p style="Margin:0;line-height:21px;color:#333333;font-size:14px"><strong>SuperHeroCPR</strong></p></td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><h2 style="Margin:0;line-height:29px;font-size:24px;color:#e1261d">Welcomes You New Hero!</h2></td>
                                </tr>
                                <tr>
                                  <td class="es-m-txt-c" align="left" style="padding:0;Margin:0;padding-top:10px"><h1 style="font-size:22px;margin:8px 0">Welcome, ${safeFirstName}!</h1><p style="Margin:0;line-height:21px;color:#000000;font-size:14px">Today you have taken an important step. Getting educated on proper CPR practices is the first step to saving the life of someone choking, having a heart attack or any other cardio or pulmonary problems.</p></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Image / CTA -->
            <table cellpadding="0" cellspacing="0" class="es-content" align="center" style="width:100%">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table bgcolor="#ffffff" class="es-content-body" align="center" cellpadding="0" cellspacing="0" style="background-color:#FFFFFF;width:600px">
                    <tr>
                      <td align="left" style="padding:0;Margin:0;padding-top:20px;padding-left:20px;padding-right:20px">
                        <table cellpadding="0" cellspacing="0" width="100%">
                          <tr>
                            <td align="center" valign="top" style="padding:0;Margin:0;width:560px">
                              <table cellpadding="0" cellspacing="0" width="100%" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><a target="_blank" href="https://youtu.be/JeIjJqi6WuM" style="text-decoration:underline;color:#333333;font-size:14px"><img class="adapt-img" src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/93271603261079653.png" alt="Welcome New Heroes!" width="560" title="Welcome New Heroes!" height="315" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic"></a></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Two column feature area -->
            <table class="es-content" cellspacing="0" cellpadding="0" align="center">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table class="es-content-body" cellspacing="0" cellpadding="0" bgcolor="#ffffff" align="center" style="background-color:#FFFFFF;width:600px">
                    <tr>
                      <td align="left" style="padding:20px;Margin:0">
                        <table class="es-left" cellspacing="0" cellpadding="0" align="left" style="float:left">
                          <tr>
                            <td class="es-m-p20b" align="left" style="padding:0;Margin:0;width:270px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;font-size:0px"><img class="adapt-img" src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/chest-and-hands.jpg" alt style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic" width="270" height="280"></td>
                                </tr>
                                <tr>
                                  <td align="left" style="padding:0;Margin:0;padding-bottom:10px;padding-top:15px"><h3 style="Margin:0;line-height:24px;font-size:20px;color:#e1261d"><strong style="color:#e1261d">Our Instructors</strong></h3></td>
                                </tr>
                                <tr>
                                  <td class="es-m-txt-c" align="left" style="padding:0;Margin:0;padding-bottom:20px"><p style="Margin:0;line-height:21px;color:#333333;font-size:14px">There's a saying, "<strong><em><span>Those who can't do, teach</span></em></strong>". Well, here at <strong><span>SuperHeroCPR</span></strong> our instructors not only teach, but they <strong><span>do</span></strong>! in fact, they "do" regularly.</p><p style="Margin:0;line-height:21px;color:#333333;font-size:14px">You can trust that the information is not only <strong><span>up-to-date</span></strong> in theory but also in practice. And we get A LOT of practice. With <strong><em><span>THOUSANDS</span></em></strong> <em><span>of documented CPR performances</span></em> on real patients, we do, did, and done!!</p><p style="Margin:0;line-height:21px;color:#333333;font-size:14px">Now it's <strong><span>YOUR</span></strong> time to <a target="_blank" href="https://superherocpr.com/" style="text-decoration:underline;color:#333333;font-size:14px">JOIN US!</a> We need your help to keep your family safe.</p></td>
                                </tr>
                                <tr>
                                  <td align="left" style="padding:0;Margin:0"><span class="es-button-border" style="border-style:solid;border-color:#808080;background:#FFFFFF;border-width:2px;display:inline-block;border-radius:0px;width:auto"><a href="https://superherocpr.com" class="es-button" target="_blank" style="color:#cc0000;font-size:16px;border-style:solid;border-color:#FFFFFF;border-width:5px 30px 5px 30px;display:inline-block;background:#FFFFFF;border-radius:0px;font-weight:bold;line-height:19px;width:auto;text-align:center">Join Us</a></span></td>
                                </tr>
                              </table>
                            </td>
                            <table class="es-right" cellspacing="0" cellpadding="0" align="right" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;border-spacing:0px;float:right">
                              <tr>
                                <td class="es-m-p20b" align="left" style="padding:0;Margin:0;width:270px">
                                  <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                    <tr>
                                      <td align="center" style="padding:0;Margin:0;font-size:0px"><img class="adapt-img" src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/29811603252019707.jpg" alt style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic" width="270" height="188"></td>
                                    </tr>
                                    <tr>
                                      <td align="left" style="padding:0;Margin:0;padding-bottom:10px;padding-top:15px"><h3 style="Margin:0;line-height:24px;font-size:20px;color:#e1261d"><strong style="color:#e1261d">The JUST - US League</strong></h3></td>
                                    </tr>
                                    <tr>
                                      <td class="es-m-txt-c" align="left" style="padding:0;Margin:0;padding-bottom:20px"><p style="Margin:0;line-height:21px;color:#333333;font-size:14px">The <strong><span>JUST - US League</span></strong> is an <em><span>elite group</span></em> of super-secret, highly intelligent, extremely special individuals, not like you or me.</p><p style="Margin:0;line-height:21px;color:#333333;font-size:14px">So I guess <strong><em><span>&nbsp;it's not-so-super-secret&nbsp;</span></em></strong>and <strong><span>they are exactly like you and me</span></strong>. But they <em><span>are </span></em><strong><em><span>SPECIAL</span></em></strong>. Why?...</p><p style="Margin:0;line-height:21px;color:#333333;font-size:14px">Because <strong><span>they made the choice to become a hero</span></strong>. Always <strong><span>&nbsp;ready to save a life</span></strong> if there is a cardiac emergency. <strong><em><span>Will you stand with them?</span></em></strong></p></td>
                                    </tr>
                                    <tr>
                                      <td align="left" style="padding:0;Margin:0"><span class="es-button-border" style="border-style:solid;border-color:#808080;background:#f0f0f0;border-width:2px;display:inline-block;border-radius:0px;width:auto"><a href="https://superherocpr.com" class="es-button" target="_blank" style="color:#E1261D;font-size:16px;border-style:solid;border-color:#FFFFFF;border-width:5px 30px 5px 30px;display:inline-block;background:#FFFFFF;border-radius:0px;font-weight:bold;line-height:19px;width:auto;text-align:center">JUST-US</a></span></td>
                                    </tr>
                                  </table>
                                </td>
                              </tr>
                            </table>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Small image grid + Young Heroes (restored from template) -->
            <table cellpadding="0" cellspacing="0" class="es-content" align="center" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;border-spacing:0px;table-layout:fixed !important;width:100%">
              <tr style="border-collapse:collapse">
                <td align="center" style="padding:0;Margin:0">
                  <table class="es-content-body" cellspacing="0" cellpadding="0" bgcolor="#ffffff" align="center" style="background-color:#FFFFFF;width:600px">
                    <tr style="border-collapse:collapse">
                      <td align="left" style="padding:20px;Margin:0">
                        <!--[if mso]><table style="width:560px" cellpadding="0" cellspacing="0"><tr><td style="width:145px" valign="top"><![endif]-->
                        <table class="es-left" cellspacing="0" cellpadding="0" align="left" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;border-spacing:0px;float:left">
                          <tr style="border-collapse:collapse">
                            <td align="left" style="padding:0;Margin:0;width:125px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr style="border-collapse:collapse">
                                  <td align="center" style="padding:0;Margin:0;padding-bottom:20px;font-size:0px"><img src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/11491603258010118.jpg" alt class="adapt-img" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic" width="125" height="88"></td>
                                </tr>
                              </table>
                            </td>
                            <td style="padding:0;Margin:0;width:20px"></td>
                            <td align="left" style="padding:0;Margin:0;width:125px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr style="border-collapse:collapse">
                                  <td align="center" style="padding:0;Margin:0;padding-bottom:20px;font-size:0px"><img src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/22921603258025841.jpg" alt class="adapt-img" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic" width="125" height="88"></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr style="border-collapse:collapse">
                            <td align="left" style="padding:0;Margin:0;width:125px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr style="border-collapse:collapse">
                                  <td align="center" style="padding:0;Margin:0;padding-bottom:20px;font-size:0px"><img src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/1251603258042066.jpg" alt class="adapt-img" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic" width="125" height="88"></td>
                                </tr>
                              </table>
                            </td>
                            <td style="padding:0;Margin:0;width:20px"></td>
                            <td align="left" style="padding:0;Margin:0;width:125px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr style="border-collapse:collapse">
                                  <td align="center" style="padding:0;Margin:0;padding-bottom:20px;font-size:0px"><img src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/18391603258153322.jpg" alt class="adapt-img" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic" width="125" height="88"></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                        <!--[if mso]></td><td style="width:125px"></td><td style="width:125px" valign="top"><![endif]-->
                        <table class="es-right" cellspacing="0" cellpadding="0" align="right" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;border-spacing:0px;float:right">
                          <tr style="border-collapse:collapse">
                            <td class="es-m-p20b" align="left" style="padding:0;Margin:0;width:270px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr style="border-collapse:collapse">
                                  <td align="left" style="padding:0;Margin:0;padding-top:5px"><h2 style="Margin:0;line-height:26px;font-size:22px;color:#e1261d"><strong style="color:#e1261d">Young Heroes<span style="font-size:24px"></span>!</strong></h2></td>
                                </tr>
                                <tr style="border-collapse:collapse">
                                  <td class="es-m-txt-c" align="left" style="padding:0;Margin:0;padding-top:10px;padding-bottom:10px"><p style="Margin:0;line-height:21px;color:#000000;font-size:14px">There's one thing the <strong>JUST - US League</strong> doesn't have... and thats <em><strong>SIDE-KICKS!</strong></em><br><br>These <strong>HEROES</strong> might be young, but they <strong>DON'T</strong> play second fiddle. They are equipped with the skills <em><strong>to save a life!</strong></em></p></td>
                                </tr>
                                <tr style="border-collapse:collapse">
                                  <td class="es-m-txt-c" align="left" style="padding:0;Margin:0"><p style="Margin:0;line-height:21px;color:#333333;font-size:14px"><u>Learn</u><a href="https://superherocpr.com" target="_blank" style="text-decoration:underline;color:#333333;font-size:14px">&nbsp;More +</a></p></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                        <!--[if mso]></td></tr></table><![endif]--></td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Footer -->
            <table cellpadding="0" cellspacing="0" class="es-footer" align="center" style="width:100%;background-color:transparent;background-repeat:repeat;background-position:center top">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table class="es-footer-body" style="background-color:#333333;width:600px" cellspacing="0" cellpadding="0" bgcolor="#333333" align="center">
                    <tr>
                      <td align="left" style="padding:20px;Margin:0">
                        <table width="100%" cellspacing="0" cellpadding="0">
                          <tr>
                            <td valign="top" align="center" style="padding:0;Margin:0;width:560px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><h3 style="Margin:0;line-height:30px;font-size:20px;color:#ffffff">Let's get social!</h3></td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;padding-top:10px;padding-bottom:10px;font-size:0px">
                                    <table class="es-table-not-adapt es-social" cellspacing="0" cellpadding="0" role="presentation">
                                      <tr>
                                        <td valign="top" align="center" style="padding:0;Margin:0;padding-right:20px"><a href="https://www.facebook.com/1HeroWay/" style="text-decoration:underline;color:#FFFFFF;font-size:14px"><img title="Facebook" src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/facebook-logo-gray.png" alt="Fb" width="32" height="32" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic"></a></td>
                                        <td valign="top" align="center" style="padding:0;Margin:0"><a href="https://www.youtube.com/channel/UCuRG_ZiO1WoOXZxyRzgTDxA" style="text-decoration:underline;color:#FFFFFF;font-size:14px"><img title="Youtube" src="https://superherocpr-assets-prod.s3.us-east-2.amazonaws.com/email-assets/welcome-hero/youtube-logo-gray.png" alt="Yt" width="32" height="32" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic"></a></td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;padding-top:10px;padding-bottom:10px"><p style="Margin:0;color:#FFFFFF;font-size:14px">© ${new Date().getFullYear()}&nbsp;SuperHeroCPR</p></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

          </td>
        </tr>
      </table>
    </div>
  `;

  return {
    subject: "Welcome to SuperHeroCPR!",
    // Standalone: this Stripo design paints its own header and footer.
    html: wrapStandaloneEmail(content),
  };
}

// ── 3. Contact form — business notification ────────────────────────────────────

/**
 * Sent to contact@superherocpr.com when a visitor submits the public contact form.
 * All user-supplied values are escaped before insertion.
 * Triggered by: POST /api/contact
 * @param name        - Submitter's full name.
 * @param email       - Submitter's email address.
 * @param phone       - Submitter's phone number (null if not provided).
 * @param inquiryType - Selected inquiry category.
 * @param message     - The message body.
 */
export function contactNotificationEmail({
  name,
  email,
  phone,
  inquiryType,
  message,
}: {
  name: string;
  email: string;
  phone: string | null;
  inquiryType: string;
  message: string;
}): EmailContent {
  const safeName        = escapeHtml(name.trim());
  const safeEmail       = escapeHtml(email.trim());
  const safePhone       = escapeHtml(phone ?? "Not provided");
  const safeInquiryType = escapeHtml(inquiryType.trim());
  // Preserve newlines as <br> tags for readability in the email client
  const safeMessage     = escapeHtml(message.trim()).replace(/\n/g, "<br>");

  return {
    subject: `New Contact Form Submission - ${inquiryType.trim()}`,
    html: wrapEmail(`
      <h2>New contact form submission</h2>
      <table>
        <tr><td><strong>Name:</strong></td><td>${safeName}</td></tr>
        <tr><td><strong>Email:</strong></td><td>${safeEmail}</td></tr>
        <tr><td><strong>Phone:</strong></td><td>${safePhone}</td></tr>
        <tr><td><strong>Inquiry type:</strong></td><td>${safeInquiryType}</td></tr>
      </table>
      <h3>Message:</h3>
      <p>${safeMessage}</p>
    `),
  };
}

// ── 4. Contact form — auto-reply to submitter ──────────────────────────────────

/**
 * Sent to the person who submitted the contact form to confirm receipt.
 * Triggered by: POST /api/contact
 * @param firstName - Submitter's first name (extracted from their full name).
 */
export function contactAutoReplyEmail({ firstName }: { firstName: string }): EmailContent {
  const safeFirstName = escapeHtml(firstName);

  return {
    subject: "We received your message - SuperHeroCPR",
    html: wrapEmail(`
      <h1>Thanks for reaching out, ${safeFirstName}!</h1>
      <p>We received your message and will get back to you within 1 business day.</p>
      <p>If your matter is urgent, you can also reach us at:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 5. Account deleted confirmation ───────────────────────────────────────────

/**
 * Sent to a customer after their account has been archived (deleted).
 * Triggered by: POST /api/account/archive
 * @param firstName - The customer's first name (from their profile).
 */
export function accountDeletedEmail({ firstName }: { firstName: string }): EmailContent {
  return {
    subject: "Your SuperHeroCPR account has been deleted",
    html: wrapEmail(`
      <h1>Account Deleted</h1>
      <p>Hi ${escapeHtml(firstName.trim())},</p>
      <p>Your SuperHeroCPR account has been successfully deleted. You will no longer be able to log in.</p>
      <p>Your certification history has been preserved for our records.</p>
      <p>If you believe this was a mistake or wish to restore your account, please contact us at
        <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a> or call (813) 966-3969.
      </p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 6. Order shipped ───────────────────────────────────────────────────────────

/** A single line item in a shipped order email. */
export interface OrderEmailItem {
  productName: string;
  size: string;
  quantity: number;
  priceAtPurchase: number;
}

/**
 * Sent to a customer when an admin marks their merch order as shipped.
 * Builds the order summary table internally from the items array.
 * Triggered by: POST /api/orders/mark-shipped
 * @param firstName     - Customer's first name.
 * @param trackingNumber - Shipping tracking number.
 * @param carrier       - Carrier name (optional).
 * @param items         - Array of line items in the order.
 * @param totalAmount   - Order total in dollars.
 * @param shippingName  - Recipient name on the shipping address.
 * @param shippingCity  - Shipping city.
 * @param shippingState - Shipping state.
 */
export function orderShippedEmail({
  firstName,
  trackingNumber,
  carrier,
  items,
  totalAmount,
  shippingName,
  shippingCity,
  shippingState,
}: {
  firstName: string;
  trackingNumber: string;
  carrier: string | null;
  items: OrderEmailItem[];
  totalAmount: number;
  shippingName: string;
  shippingCity: string;
  shippingState: string;
}): EmailContent {
  const carrierLine = carrier
    ? `<p><strong>Carrier:</strong> ${escapeHtml(carrier.trim())}</p>`
    : "";

  const itemsHtml = items
    .map(
      (item) => `<tr>
        <td style="padding:4px 8px">${escapeHtml(item.productName)}</td>
        <td style="padding:4px 8px">${escapeHtml(item.size)}</td>
        <td style="padding:4px 8px;text-align:center">${item.quantity}</td>
        <td style="padding:4px 8px;text-align:right">$${item.priceAtPurchase.toFixed(2)}</td>
      </tr>`
    )
    .join("");

  return {
    subject: "Your SuperHeroCPR order has shipped!",
    html: wrapEmail(`
      <h1>Your order is on the way, ${escapeHtml(firstName.trim())}!</h1>
      <p>Your SuperHeroCPR order has shipped.</p>
      <p><strong>Tracking number:</strong> ${escapeHtml(trackingNumber.trim())}</p>
      ${carrierLine}
      <h3>Your order:</h3>
      <table border="1" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">
        <thead>
          <tr style="background:#f3f4f6">
            <th style="padding:4px 8px;text-align:left">Product</th>
            <th style="padding:4px 8px;text-align:left">Size</th>
            <th style="padding:4px 8px;text-align:center">Qty</th>
            <th style="padding:4px 8px;text-align:right">Price</th>
          </tr>
        </thead>
        <tbody>${itemsHtml}</tbody>
      </table>
      <p style="margin-top:12px"><strong>Order Total: $${totalAmount.toFixed(2)}</strong></p>
      <p>Shipping to: ${escapeHtml(shippingName)}, ${escapeHtml(shippingCity)}, ${escapeHtml(shippingState)}</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 7. Staff invite ────────────────────────────────────────────────────────────

/**
 * Sent to a newly invited staff member with their account setup link.
 * User-supplied values (firstName, personalMessage, roleLabel) are escaped.
 * Triggered by: POST /api/staff/invite
 * @param firstName       - Staff member's first name.
 * @param personalMessage - Optional personal message from the inviting admin.
 * @param roleLabel       - Human-readable role string (e.g. "Instructor").
 * @param actionLink      - Supabase-generated password setup link.
 * @param isTeaching      - Whether the role teaches classes (instructor or manager),
 *                          which shows the payout setup reminder.
 */
export function staffInviteEmail({
  firstName,
  personalMessage,
  roleLabel,
  actionLink,
  isTeaching,
}: {
  firstName: string;
  personalMessage: string | null;
  roleLabel: string;
  actionLink: string;
  isTeaching: boolean;
}): EmailContent {
  const safePersonalMessage = personalMessage?.trim()
    ? `<p>${escapeHtml(personalMessage.trim())}</p>`
    : "";

  const payoutNote = isTeaching
    ? `<p><strong>Important:</strong> Once you log in, add the PayPal email where you'd like
       your teaching payouts sent. You'll need it before you can send invoices. Open
       Payout Settings in the admin menu to get set up.</p>`
    : "";

  return {
    subject: "You've been invited to join SuperHeroCPR",
    html: wrapEmail(`
      <h1>Welcome to the SuperHeroCPR team, ${escapeHtml(firstName.trim())}!</h1>
      ${safePersonalMessage}
      <p>Your account has been created with the role of <strong>${escapeHtml(roleLabel)}</strong>.</p>
      <p>Click the link below to set your password and activate your account.</p>
      <p><a href="${escapeHtml(actionLink)}">Set My Password →</a></p>
      <p>This link expires in 24 hours.</p>
      ${payoutNote}
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

/**
 * Sent to an existing customer whose account an admin has made staff.
 * Their password already works, so this links to login, not password setup.
 * Triggered by: POST /api/staff/invite when promoteExisting is true.
 * @param firstName       - Their first name.
 * @param personalMessage - Optional personal message from the admin.
 * @param roleLabel       - Human-readable role string (e.g. "Instructor").
 * @param loginLink       - Link to the login page.
 * @param isTeaching      - Whether to show the payout setup reminder.
 */
export function staffPromotedEmail({
  firstName,
  personalMessage,
  roleLabel,
  loginLink,
  isTeaching,
}: {
  firstName: string;
  personalMessage: string | null;
  roleLabel: string;
  loginLink: string;
  isTeaching: boolean;
}): EmailContent {
  const safePersonalMessage = personalMessage?.trim()
    ? `<p>${escapeHtml(personalMessage.trim())}</p>`
    : "";
  const payoutNote = isTeaching
    ? `<p><strong>Important:</strong> Once you log in, add the PayPal email where you'd like
       your teaching payouts sent. You'll need it before you can send invoices. Open
       Payout Settings in the admin menu to get set up.</p>`
    : "";

  return {
    subject: "You've joined the SuperHeroCPR team",
    html: wrapEmail(`
      <h1>Welcome to the SuperHeroCPR team, ${escapeHtml(firstName.trim())}!</h1>
      ${safePersonalMessage}
      <p>Your existing account now has the role of <strong>${escapeHtml(roleLabel)}</strong>.</p>
      <p>Sign in with your usual email and password to get to the admin area.</p>
      <p><a href="${escapeHtml(loginLink)}">Sign In →</a></p>
      ${payoutNote}
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 8. Customer setup email (created by admin) ─────────────────────────────────

/**
 * Sent to a new customer when an admin creates their account manually.
 * Triggered by: POST /api/customers/create
 * @param firstName - Customer's first name.
 * @param setupLink - Supabase-generated password setup link.
 */
export function customerSetupEmail({
  firstName,
  setupLink,
}: {
  firstName: string;
  setupLink: string;
}): EmailContent {
  return {
    subject: "Set up your SuperHeroCPR account",
    html: wrapEmail(`
      <h1>Welcome to SuperHeroCPR, ${escapeHtml(firstName.trim())}!</h1>
      <p>An account has been created for you. Click the link below to set your password and activate your account.</p>
      <p><a href="${escapeHtml(setupLink)}">Set My Password →</a></p>
      <p>This link expires in 24 hours.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 9. Password reset (sent by admin on behalf of customer) ───────────────────

/**
 * Sent to a customer when a staff member triggers a password reset for them.
 * Triggered by: POST /api/customers/[id]/send-password-reset
 * @param firstName  - Customer's first name.
 * @param actionLink - Supabase-generated password reset link.
 */
export function passwordResetEmail({
  firstName,
  actionLink,
}: {
  firstName: string;
  actionLink: string;
}): EmailContent {
  return {
    subject: "Reset your SuperHeroCPR password",
    html: wrapEmail(`
      <h1>Password Reset</h1>
      <p>Hi ${escapeHtml(firstName.trim())},</p>
      <p>A staff member has sent you a password reset link. Click below to set a new password for your SuperHeroCPR account.</p>
      <p><a href="${escapeHtml(actionLink)}">Reset My Password →</a></p>
      <p>This link expires in 24 hours. If you did not expect this email, you can safely ignore it.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 10. Certification expiry reminder ─────────────────────────────────────────

/**
 * Sent to a customer whose CPR certification has reached one of the
 * 90/60/30/7-day-before-expiry reminder milestones.
 * Triggered by: POST /api/certifications/send-reminders (cron + manual batch)
 * @param firstName     - Customer's first name.
 * @param certName      - The name of the certification type (e.g. "BLS for Healthcare Providers").
 * @param daysRemaining - Number of days until the certification expires.
 */
export function certReminderEmail({
  firstName,
  certName,
  daysRemaining,
}: {
  firstName: string;
  certName: string;
  daysRemaining: number;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeCertName = escapeHtml(certName.trim());
  const dayText = `${daysRemaining} day${daysRemaining !== 1 ? "s" : ""}`;

  const content = `
    <style type="text/css">
#outlook a { padding:0; }
.ExternalClass { width:100%; }
.ExternalClass, .ExternalClass p, .ExternalClass span, .ExternalClass font, .ExternalClass td, .ExternalClass div { line-height:100%; }
.es-button { mso-style-priority:100!important; text-decoration:none!important; }
a[x-apple-data-detectors] { color:inherit!important; text-decoration:none!important; font-size:inherit!important; font-family:inherit!important; font-weight:inherit!important; line-height:inherit!important; }
.es-desk-hidden { display:none; float:left; overflow:hidden; width:0; max-height:0; line-height:0; mso-hide:all; }
[data-ogsb] .es-button { border-width:0!important; padding:5px 30px 5px 30px!important; }
@media only screen and (max-width:600px) {
  p, ul li, ol li, a { line-height:150%!important }
  h1 { font-size:30px!important; text-align:center; line-height:120%!important }
  h2 { font-size:26px!important; text-align:center; line-height:120%!important }
  h3 { font-size:20px!important; text-align:center; line-height:120%!important }
  .es-menu td a { font-size:13px!important }
  .es-header-body p, .es-header-body ul li, .es-header-body ol li, .es-header-body a { font-size:16px!important }
  .es-content-body p, .es-content-body ul li, .es-content-body ol li, .es-content-body a { font-size:16px!important }
  .es-footer-body p, .es-footer-body ul li, .es-footer-body ol li, .es-footer-body a { font-size:16px!important }
  .es-infoblock p, .es-infoblock ul li, .es-infoblock ol li, .es-infoblock a { font-size:12px!important }
  *[class="gmail-fix"] { display:none!important }
  .es-m-txt-c, .es-m-txt-c h1, .es-m-txt-c h2, .es-m-txt-c h3 { text-align:center!important }
  .es-m-txt-r, .es-m-txt-r h1, .es-m-txt-r h2, .es-m-txt-r h3 { text-align:right!important }
  .es-m-txt-l, .es-m-txt-l h1, .es-m-txt-l h2, .es-m-txt-l h3 { text-align:left!important }
  .es-m-txt-r img, .es-m-txt-c img, .es-m-txt-l img { display:inline!important }
  .es-button-border { display:block!important }
  .es-btn-fw { border-width:10px 0px!important; text-align:center!important }
  .es-adaptive table, .es-btn-fw, .es-btn-fw-brdr, .es-left, .es-right { width:100%!important }
  .es-content table, .es-header table, .es-footer table, .es-content, .es-footer, .es-header { width:100%!important; max-width:600px!important }
  .es-adapt-td { display:block!important; width:100%!important }
  .adapt-img { width:100%!important; height:auto!important }
  .es-m-p0 { padding:0px!important }
  .es-m-p0r { padding-right:0px!important }
  .es-m-p0l { padding-left:0px!important }
  .es-m-p0t { padding-top:0px!important }
  .es-m-p0b { padding-bottom:0!important }
  .es-m-p20b { padding-bottom:20px!important }
  .es-mobile-hidden, .es-hidden { display:none!important }
  tr.es-desk-hidden, td.es-desk-hidden, table.es-desk-hidden { width:auto!important; overflow:visible!important; float:none!important; max-height:inherit!important; line-height:inherit!important }
  tr.es-desk-hidden { display:table-row!important }
  table.es-desk-hidden { display:table!important }
  td.es-desk-menu-hidden { display:table-cell!important }
  .es-menu td { width:1%!important }
  table.es-table-not-adapt, .esd-block-html table { width:auto!important }
  table.es-social { display:inline-block!important }
  table.es-social td { display:inline-block!important }
  a.es-button, button.es-button { font-size:16px!important; display:block!important; border-width:10px 0px 10px 0px!important }
}
    </style>

    <div class="es-wrapper-color" style="background-color:#FFFFFF">
      <table class="es-wrapper" width="100%" cellspacing="0" cellpadding="0" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;border-spacing:0px;padding:0;Margin:0;width:100%;height:100%;background-repeat:repeat;background-position:center top;background-color:#FFFFFF">
        <tr style="border-collapse:collapse">
          <td valign="top" style="padding:0;Margin:0">

            <!-- Main hero (top infoblock and header removed to rely on global wrapper banner) -->
            <table class="es-content" cellspacing="0" cellpadding="0" align="center" style="table-layout:fixed !important;width:100%">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table class="es-content-body" cellspacing="0" cellpadding="0" bgcolor="#ffffff" align="center" style="background-color:#FFFFFF;width:600px">
                    <tr>
                      <td align="left" bgcolor="#ffffff" style="padding:0;Margin:0;padding-top:20px;padding-left:20px;padding-right:20px;background-color:#ffffff">
                        <table width="100%" cellspacing="0" cellpadding="0">
                          <tr>
                            <td valign="top" align="center" style="padding:0;Margin:0;width:560px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><p style="Margin:0;line-height:21px;color:#333333;font-size:14px"><strong>SuperHeroCPR</strong></p></td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><h2 style="Margin:0;line-height:29px;font-size:24px;color:#e1261d">Hi ${safeFirstName}, Your Certification Expires Soon!</h2></td>
                                </tr>
                                <tr>
                                  <td class="es-m-txt-c" align="left" style="padding:0;Margin:0;padding-top:10px"><p style="Margin:0;line-height:21px;color:#000000;font-size:14px;margin-top:8px">But we've got you covered, Hero! We are ready with up-to-date guidelines and best practices from the American Heart Association, delivered with the easy-to-learn approach of SuperHeroCPR.</p></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Image / CTA -->
            <table cellpadding="0" cellspacing="0" class="es-content" align="center" style="width:100%">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table bgcolor="#ffffff" class="es-content-body" align="center" cellpadding="0" cellspacing="0" style="background-color:#FFFFFF;width:600px">
                    <tr>
                      <td align="left" style="padding:0;Margin:0;padding-top:20px;padding-left:20px;padding-right:20px">
                        <table cellpadding="0" cellspacing="0" width="100%">
                          <tr>
                            <td align="center" valign="top" style="padding:0;Margin:0;width:560px">
                              <table cellpadding="0" cellspacing="0" width="100%" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><a target="_blank" href="https://apps.apple.com/us/app/cpr-super-hero/id1527298859" style="text-decoration:underline;color:#333333;font-size:14px"><img class="adapt-img" src="https://obwshc.stripocdn.email/content/guids/CABINET_7baf845b7c19c5a1d2035b63f9dc2b5a/images/76741620341738726.jpg" alt="Renew" width="560" title="Renew" height="280" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic"></a></td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;padding-bottom:18px"><h2 style="Margin:0;line-height:29px;font-size:20px;color:#e1261d">Book Your Class Before Your Certification Expires!</h2></td>
                                </tr>
                                <tr>
                                  <td class="es-m-txt-c" align="center" style="padding:0;Margin:0;padding-bottom:18px;padding-left:36px;padding-right:36px">
                                    <p style="Margin:0 0 10px 0;line-height:22px;color:#333333;font-size:15px">You are part of the <strong><u>JUST - US League</u></strong>.</p>
                                    <p style="Margin:0;line-height:22px;color:#333333;font-size:15px">Your ${safeCertName} certification expires in <strong>${dayText}</strong>. Book a renewal class today to stay certified.</p>
                                  </td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;padding-top:18px;padding-bottom:24px">
                                    <span class="es-button-border" style="border-style:solid;border-color:#808080;background:#FFFFFF;border-width:2px;display:inline-block;border-radius:4px;width:auto">
                                      <a href="https://superherocpr.com/#book" class="es-button es-button-1" target="_blank" style="color:#E1261D;font-size:16px;border-style:solid;border-color:#FFFFFF;border-width:12px 20px;display:inline-block;background:#FFFFFF;border-radius:4px;font-weight:bold;line-height:19px;text-align:center">BOOK NOW</a>
                                    </span>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Footer -->
            <table cellpadding="0" cellspacing="0" class="es-footer" align="center" style="width:100%;background-color:transparent;background-repeat:repeat;background-position:center top">
              <tr>
                <td align="center" style="padding:0;Margin:0">
                  <table class="es-footer-body" style="background-color:#333333;width:600px" cellspacing="0" cellpadding="0" bgcolor="#333333" align="center">
                    <tr>
                      <td align="left" style="padding:20px;Margin:0">
                        <table width="100%" cellspacing="0" cellpadding="0">
                          <tr>
                            <td valign="top" align="center" style="padding:0;Margin:0;width:560px">
                              <table width="100%" cellspacing="0" cellpadding="0" role="presentation">
                                <tr>
                                  <td align="center" style="padding:0;Margin:0"><h3 style="Margin:0;line-height:30px;font-size:20px;color:#ffffff">Let's get social!</h3></td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;padding-top:10px;padding-bottom:10px;font-size:0px">
                                    <table class="es-table-not-adapt es-social" cellspacing="0" cellpadding="0" role="presentation">
                                      <tr>
                                        <td valign="top" align="center" style="padding:0;Margin:0;padding-right:20px"><a href="https://www.facebook.com/1HeroWay/" style="text-decoration:underline;color:#FFFFFF;font-size:14px"><img title="Facebook" src="https://obwshc.stripocdn.email/content/assets/img/social-icons/logo-gray/facebook-logo-gray.png" alt="Fb" width="32" height="32" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic"></a></td>
                                        <td valign="top" align="center" style="padding:0;Margin:0"><a href="https://www.youtube.com/channel/UCuRG_ZiO1WoOXZxyRzgTDxA" style="text-decoration:underline;color:#FFFFFF;font-size:14px"><img title="Youtube" src="https://obwshc.stripocdn.email/content/assets/img/social-icons/logo-gray/youtube-logo-gray.png" alt="Yt" width="32" height="32" style="display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic"></a></td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding:0;Margin:0;padding-top:10px;padding-bottom:10px"><p style="Margin:0;color:#FFFFFF;font-size:14px">© ${new Date().getFullYear()}&nbsp;SuperHeroCPR</p></td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

          </td>
        </tr>
      </table>
    </div>
  `;

  return {
    subject: "Your CPR Certification Expires Soon",
    // Standalone: this Stripo design paints its own header and footer.
    html: wrapStandaloneEmail(content),
  };
}

// ── 11. Invoice paid — notification to instructor ─────────────────────────────

/**
 * Sent to the instructor when one of their invoices is marked as paid.
 * Triggered by: POST /api/invoices/mark-paid
 * @param firstName      - Instructor's first name.
 * @param invoiceNumber  - Invoice number (e.g. "INV-0042").
 * @param recipientName  - Name of the company or individual who was invoiced.
 * @param studentCount   - Number of student spots reserved.
 */
export function invoicePaidEmail({
  firstName,
  invoiceNumber,
  recipientName,
  studentCount,
}: {
  firstName: string;
  invoiceNumber: string;
  recipientName: string;
  studentCount: number;
}): EmailContent {
  return {
    subject: `Invoice ${invoiceNumber} marked as paid`,
    html: wrapEmail(`
      <p>Hi ${escapeHtml(firstName.trim())},</p>
      <p>Invoice <strong>${escapeHtml(invoiceNumber.trim())}</strong> for ${escapeHtml(recipientName.trim())} has been marked as paid.</p>
      <p>${studentCount} student spot${studentCount !== 1 ? "s" : ""} have been reserved for the class.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 12. Invoice resend ─────────────────────────────────────────────────────────

/**
 * Sent when an instructor or admin resends an existing invoice.
 * Formats the date and amount internally from raw values.
 * Triggered by: POST /api/invoices/resend
 * @param invoiceNumber   - Invoice number.
 * @param recipientName   - Name of the recipient.
 * @param className       - Name of the CPR class.
 * @param sessionDate     - ISO date string of the class session (null if unknown).
 * @param locationName    - Venue name.
 * @param locationCity    - Venue city.
 * @param locationState   - Venue state.
 * @param instructorName  - Instructor's full name.
 * @param studentCount    - Number of students on the invoice.
 * @param totalAmount     - Invoice total in dollars (null if unavailable).
 * @param notes           - Optional notes on the invoice.
 * @param paymentPlatform - Payment platform name (e.g. "PayPal").
 */
export function invoiceResendEmail({
  invoiceNumber,
  recipientName,
  className,
  sessionDate,
  locationName,
  locationCity,
  locationState,
  instructorName,
  studentCount,
  totalAmount,
  notes,
  paymentPlatform,
}: {
  invoiceNumber: string;
  recipientName: string;
  className: string;
  sessionDate: string | null;
  locationName: string;
  locationCity: string;
  locationState: string;
  instructorName?: string | null;
  studentCount: number;
  totalAmount: number | null;
  notes: string | null;
  paymentPlatform: string | null;
}): EmailContent {
  const formattedDate = sessionDate
    ? formatClassDate(sessionDate)
    : "See your instructor for details";

  const formattedAmount =
    typeof totalAmount === "number"
      ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(totalAmount)
      : "$0.00";

  const safeInstructorName = instructorName ? escapeHtml(instructorName.trim()) : null;
  const instructorRow = safeInstructorName
    ? `<tr><td style="padding:8px;color:#555">Instructor</td><td style="padding:8px;font-weight:bold">${safeInstructorName}</td></tr>`
    : "";

  // Staff- and customer-supplied free text, all escaped before interpolation.
  const safeInvoiceNumber = escapeHtml(invoiceNumber.trim());
  const safeRecipientName = escapeHtml(recipientName.trim());
  const safeClassName = escapeHtml(className.trim());
  const safeLocationName = escapeHtml(locationName.trim());
  const safeLocationCity = escapeHtml(locationCity.trim());
  const safeLocationState = escapeHtml(locationState.trim());
  const safeNotes = notes ? escapeHtml(notes.trim()) : null;
  const safePaymentPlatform = paymentPlatform
    ? escapeHtml(paymentPlatform.trim())
    : "See your instructor";

  return {
    subject: `Invoice ${invoiceNumber.trim()} from SuperHeroCPR`,
    html: wrapEmail(`
      <h1>Invoice ${safeInvoiceNumber}</h1>
      <p>Hello ${safeRecipientName},</p>
      <p>Please find your invoice for the upcoming CPR class below.</p>
      <table style="border-collapse:collapse;width:100%;max-width:500px">
        <tr><td style="padding:8px;color:#555">Class</td><td style="padding:8px;font-weight:bold">${safeClassName}</td></tr>
        <tr><td style="padding:8px;color:#555">Date</td><td style="padding:8px">${formattedDate}</td></tr>
        <tr><td style="padding:8px;color:#555">Location</td><td style="padding:8px">${safeLocationName}, ${safeLocationCity}, ${safeLocationState}</td></tr>
        ${instructorRow}
        <tr><td style="padding:8px;color:#555">Students</td><td style="padding:8px">${studentCount}</td></tr>
        <tr><td style="padding:8px;color:#555;font-weight:bold">Total Due</td><td style="padding:8px;font-weight:bold;font-size:18px">${formattedAmount}</td></tr>
      </table>
      ${safeNotes ? `<p style="margin-top:16px;color:#555">Note: ${safeNotes}</p>` : ""}
      <p style="margin-top:24px">Payment platform: ${safePaymentPlatform}</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 13. Booking confirmation + payment receipt ────────────────────────────────

/**
 * Sent to a customer immediately after their online booking payment is captured.
 * Includes class details, instructor contact, location, amount paid, and transaction ID.
 * Triggered by: POST /api/bookings/confirm and /api/bookings/confirm-free
 * @param firstName         - Customer's first name (falls back to "there" if null).
 * @param instructorName    - Instructor's full name.
 * @param instructorEmail   - Instructor's email address (null if unavailable).
 * @param instructorPhone   - Instructor's phone number (null if unavailable).
 * @param className         - Name of the booked class.
 * @param startsAt          - ISO date-time string for the class start.
 * @param locationName      - Venue name.
 * @param locationAddress   - Street address.
 * @param locationCity      - City.
 * @param locationState     - State.
 * @param locationZip       - ZIP code.
 * @param amount            - Amount paid in dollars.
 * @param paymentProcessor  - Human-readable payment processor label (e.g. "SuperHeroCPR via PayPal").
 * @param transactionId     - PayPal capture transaction ID (null if unavailable).
 * @param addons            - Add-ons purchased with this booking, if any (name + price snapshot).
 */
export function bookingConfirmationEmail({
  firstName,
  className,
  startsAt,
  locationName,
  locationAddress,
  locationCity,
  locationState,
  locationZip,
  amount,
  paymentProcessor,
  transactionId,
  instructorName,
  instructorEmail,
  instructorPhone,
  addons,
}: {
  firstName: string | null;
  className: string;
  startsAt: string;
  locationName: string;
  locationAddress: string;
  locationCity: string;
  locationState: string;
  locationZip: string;
  amount: number;
  paymentProcessor: string;
  transactionId: string | null;
  instructorName?: string | null;
  instructorEmail?: string | null;
  instructorPhone?: string | null;
  addons?: { name: string; price: number }[];
}): EmailContent {
  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  const safeFirstName      = firstName ? escapeHtml(firstName.trim()) : null;
  const safeClassName      = escapeHtml(className.trim());
  const safeLocationName   = escapeHtml(locationName.trim());
  const safeLocationAddr   = escapeHtml(locationAddress.trim());
  const safeLocationCity   = escapeHtml(locationCity.trim());
  const safeLocationState  = escapeHtml(locationState.trim());
  const safeLocationZip    = escapeHtml(locationZip.trim());
  const safeProcessor      = escapeHtml(paymentProcessor.trim());

  const safeInstructorName  = instructorName  ? escapeHtml(instructorName.trim())  : null;
  const safeInstructorEmail = instructorEmail ? escapeHtml(instructorEmail.trim()) : null;
  const safeInstructorPhone = instructorPhone ? escapeHtml(instructorPhone.trim()) : null;

  const instructorRows = safeInstructorName
    ? [
        `<tr><td><strong>Instructor:</strong></td><td>${safeInstructorName}</td></tr>`,
        safeInstructorEmail
          ? `<tr><td><strong>Instructor email:</strong></td><td><a href="mailto:${safeInstructorEmail}" style="color:#c0392b">${safeInstructorEmail}</a></td></tr>`
          : "",
        safeInstructorPhone
          ? `<tr><td><strong>Instructor phone:</strong></td><td>${safeInstructorPhone}</td></tr>`
          : "",
      ].join("")
    : "";

  return {
    subject: `Booking Confirmed - ${className.trim()} on ${formattedDate}`,
    html: wrapEmail(`
      <h1>You're booked!</h1>
      <p>Hi ${safeFirstName ?? "there"},</p>
      <p>Your booking for <strong>${safeClassName}</strong> has been confirmed. Here are your details:</p>
      <table cellpadding="6">
        <tr><td><strong>Class:</strong></td><td>${safeClassName}</td></tr>
        <tr><td><strong>Date:</strong></td><td>${formattedDate}</td></tr>
        <tr><td><strong>Time:</strong></td><td>${formattedTime}</td></tr>
        <tr>
          <td style="vertical-align:top"><strong>Location:</strong></td>
          <td>${safeLocationName}<br>${safeLocationAddr}<br>${safeLocationCity}, ${safeLocationState} ${safeLocationZip}</td>
        </tr>
        ${instructorRows}
        ${
          addons && addons.length > 0
            ? `<tr><td style="vertical-align:top"><strong>Add-ons:</strong></td><td>${addons
                .map((a) => `${escapeHtml(a.name)} ($${a.price.toFixed(2)})`)
                .join("<br>")}</td></tr>`
            : ""
        }
        <tr><td><strong>Amount paid:</strong></td><td>$${amount.toFixed(2)}</td></tr>
        <tr><td><strong>Payment processed by:</strong></td><td>${safeProcessor}</td></tr>
        <tr><td><strong>Transaction ID:</strong></td><td>${transactionId ?? "N/A"}</td></tr>
      </table>
      <p>Please arrive a few minutes early. Wear comfortable clothing.</p>
      <p>Need to reschedule? Call us at ${safeInstructorPhone ?? BUSINESS_PHONE}.</p>
      <p>See you in class!</p>
      <p>— The SuperHeroCPR Team</p>
    `),
  };
}

// ── 14. Invoice email (new invoice sent to recipient) ─────────────────────────

/**
 * Sent to the invoice recipient when a new invoice is created.
 * For group invoices, includes a "Submit Your Roster" button.
 * Builds the full email body internally including conditional rows.
 * Triggered by: POST /api/invoices/create (via sendInvoiceEmail helper)
 * @param invoiceNumber  - Invoice number.
 * @param recipientName  - Recipient's name.
 * @param invoiceType    - "individual" or "group".
 * @param companyName    - Company name (group invoices only, else null).
 * @param studentCount   - Number of students on the invoice.
 * @param totalAmount    - Invoice total in dollars.
 * @param className      - Name of the CPR class.
 * @param classDate      - ISO date string for the class.
 * @param locationName   - Venue name.
 * @param locationCity   - Venue city.
 * @param locationState  - Venue state.
 * @param notes          - Optional instructor notes.
 * @param paymentLink    - Direct payment URL (null if not provided).
 * @param instructorName - Instructor's name.
 * @param isUpdate       - True when this re-sends an edited invoice (POST /api/invoices/edit).
 */
export function invoiceEmail({
  invoiceNumber,
  recipientName,
  invoiceType,
  companyName,
  studentCount,
  totalAmount,
  className,
  classDate,
  locationName,
  locationCity,
  locationState,
  instructorName,
  notes,
  paymentLink,
  isUpdate = false,
}: {
  invoiceNumber: string;
  recipientName: string;
  invoiceType: "individual" | "group";
  companyName: string | null;
  studentCount: number;
  totalAmount: number;
  className: string;
  classDate: string;
  locationName: string;
  locationCity: string;
  locationState: string;
  instructorName?: string | null;
  notes: string | null;
  paymentLink: string | null;
  /** True when staff edited an invoice already sent; the email then says so, so it is not read as a second bill. */
  isUpdate?: boolean;
}): EmailContent {
  const formattedDate = formatClassDate(classDate);

  const formattedAmount = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(totalAmount);

  // Every one of these is staff- or customer-supplied free text typed into the
  // invoice form, so all of it is escaped before it reaches the HTML body.
  const safeInvoiceNumber = escapeHtml(invoiceNumber.trim());
  const safeRecipientName = escapeHtml(recipientName.trim());
  const safeClassName = escapeHtml(className.trim());
  const safeLocationName = escapeHtml(locationName.trim());
  const safeLocationCity = escapeHtml(locationCity.trim());
  const safeLocationState = escapeHtml(locationState.trim());

  const instructorRow = instructorName
    ? `<tr>
        <td style="padding:6px 0;color:#6b7280;font-size:14px;">Instructor:</td>
        <td style="padding:6px 0;font-size:14px;">${escapeHtml(instructorName.trim())}</td>
       </tr>`
    : "";

  const companyRow = companyName
    ? `<tr>
        <td style="padding:6px 0;color:#6b7280;font-size:14px;">Company:</td>
        <td style="padding:6px 0;font-size:14px;">${escapeHtml(companyName.trim())}</td>
       </tr>`
    : "";

  const notesRow = notes
    ? `<tr>
        <td style="padding:6px 0;color:#6b7280;font-size:14px;vertical-align:top;">Note:</td>
        <td style="padding:6px 0;font-size:14px;">${escapeHtml(notes.trim())}</td>
       </tr>`
    : "";

  // paymentLink lands in an href, so it is escaped for attribute context too —
  // escapeHtml turns a `"` into `&quot;`, which is what stops a crafted link
  // from closing the attribute and adding its own.
  const safePaymentLink = paymentLink ? escapeHtml(paymentLink.trim()) : null;
  const paymentRow = safePaymentLink
    ? `<tr>
        <td style="padding:6px 0;color:#6b7280;font-size:14px;">Pay here:</td>
        <td style="padding:6px 0;font-size:14px;"><a href="${safePaymentLink}" style="color:#dc2626;">${safePaymentLink}</a></td>
       </tr>`
    : "";

  // Group invoices include a roster submission prompt so the company can
  // pre-register attendees and save time on class day.
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "https://superherocpr.com";
  const rosterSection =
    invoiceType === "group"
      ? `<hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
         <p style="font-size:14px;color:#374151;font-weight:600;">Submitting your student roster</p>
         <p style="font-size:14px;color:#6b7280;">
           If you have a list of staff attending this class, you can submit it in advance to save time on class day.
           This is only needed if you have multiple attendees to pre-register them. Attached to this email is the roster template CSV you should use to fill in your attendees.
         </p>
         <p style="font-size:14px;color:#6b7280;">Your invoice number: <strong>${safeInvoiceNumber}</strong></p>
         <p>
           <a href="${baseUrl}/submit-roster?invoice=${encodeURIComponent(invoiceNumber.trim())}"
              style="display:inline-block;background:#dc2626;color:white;padding:10px 20px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:600;">
             Submit Your Roster →
           </a>
         </p>
         <p style="font-size:12px;color:#9ca3af;">Note: Individual students do not need to submit a roster.</p>`
      : "";

  return {
    subject: `${isUpdate ? "Updated invoice" : "Invoice"} ${invoiceNumber} - ${className} on ${formattedDate}`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">${isUpdate ? "Updated invoice from SuperHeroCPR" : "Invoice from SuperHeroCPR"}</h1>
      ${isUpdate ? `<p style="font-size:14px;color:#374151;margin-bottom:16px;">This replaces the invoice we sent earlier. The details below are the current amount due; you do not owe the earlier amount as well.</p>` : ""}
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">Invoice number: <strong>${safeInvoiceNumber}</strong></p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">To:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeRecipientName}</td>
        </tr>
        ${companyRow}
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Class:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClassName}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Location:</td>
          <td style="padding:6px 0;font-size:14px;">${safeLocationName}, ${safeLocationCity}, ${safeLocationState}</td>
        </tr>
        ${instructorRow}
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Students:</td>
          <td style="padding:6px 0;font-size:14px;">${studentCount}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Amount:</td>
          <td style="padding:6px 0;font-size:16px;font-weight:700;color:#111827;">${formattedAmount}</td>
        </tr>
        ${notesRow}
        ${paymentRow}
      </table>

      ${rosterSection}

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        This invoice was sent by a SuperHeroCPR instructor. For questions, reply to this email.
      </p>
    `),
  };
}

// ── 15. Self-service password reset ───────────────────────────────────────────

/**
 * Sent to a customer when they request a password reset themselves via
 * /book/forgot-password. Uses a Supabase-generated recovery link that
 * redirects to /book/reset-password after token exchange.
 * Triggered by: POST /api/auth/reset-password
 * @param actionLink - Supabase-generated password reset link.
 */
export function selfServicePasswordResetEmail({
  actionLink,
}: {
  actionLink: string;
}): EmailContent {
  return {
    subject: "Reset your SuperHeroCPR password",
    html: wrapEmail(`
      <h1>Password Reset Request</h1>
      <p>We received a request to reset the password for your SuperHeroCPR account.</p>
      <p>Click the button below to choose a new password. This link expires in <strong>24 hours</strong>.</p>

      <p style="margin:24px 0;">
        <a href="${escapeHtml(actionLink)}"
           style="display:inline-block;background-color:#dc2626;color:#ffffff;font-weight:700;font-size:15px;padding:14px 28px;border-radius:8px;text-decoration:none;">
          Reset My Password →
        </a>
      </p>

      <p style="font-size:13px;color:#6b7280;">
        If the button doesn&rsquo;t work, copy and paste this link into your browser:
      </p>
      <p style="font-size:13px;word-break:break-all;">
        <a href="${escapeHtml(actionLink)}" style="color:#dc2626;">${escapeHtml(actionLink)}</a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:13px;color:#6b7280;">
        If you didn&rsquo;t request a password reset, you can safely ignore this email.
        Your password will not change unless you click the link above.
      </p>
    `),
  };
}

// ── 16. Customer-Requested Class — Admin/Manager notification ─────────────────

/**
 * Sent to all super_admin and manager profiles when a customer submits a class request.
 * Links directly to the request detail page in the admin panel for review.
 * Triggered by: POST /api/class-requests
 * @param customerName      - Full name of the requesting customer.
 * @param customerEmail     - Email address of the requesting customer.
 * @param className         - Name of the requested class type.
 * @param preferredDate     - ISO date string (YYYY-MM-DD) of the preferred class date.
 * @param preferredTimeLabel - Human-readable time preference label.
 * @param groupSize         - Estimated number of attendees.
 * @param venueName         - Name of the customer's requested venue.
 * @param venueCity         - City of the requested venue.
 * @param venueState        - State of the requested venue.
 * @param requestId         - UUID of the class_requests row, used to build the admin link.
 * @param baseUrl           - App base URL for constructing the admin link.
 */
export function classRequestAdminNotificationEmail({
  customerName,
  customerEmail,
  className,
  preferredDate,
  preferredTimeLabel,
  groupSize,
  venueName,
  venueCity,
  venueState,
  requestId,
  baseUrl,
}: {
  customerName: string;
  customerEmail: string;
  className: string;
  preferredDate: string;
  preferredTimeLabel: string;
  groupSize: number;
  venueName: string;
  venueCity: string;
  venueState: string;
  requestId: string;
  baseUrl: string;
}): EmailContent {
  const safeName = escapeHtml(customerName.trim());
  const safeEmail = escapeHtml(customerEmail.trim());
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());
  const safeCity = escapeHtml(venueCity.trim());
  const safeState = escapeHtml(venueState.trim());
  const safeTime = escapeHtml(preferredTimeLabel.trim());

  const formattedDate = new Date(preferredDate + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const adminLink = `${baseUrl}/admin/class-requests/${requestId}`;

  return {
    subject: `New Class Request from ${customerName.trim()} — Action Required`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">New Class Request</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">
        A customer has requested a class at their location. Please review and approve or reject this request.
      </p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">Customer:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeName}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Email:</td>
          <td style="padding:6px 0;font-size:14px;"><a href="mailto:${safeEmail}" style="color:#dc2626;">${safeEmail}</a></td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Class Type:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Preferred Date:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Preferred Time:</td>
          <td style="padding:6px 0;font-size:14px;">${safeTime}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Group Size:</td>
          <td style="padding:6px 0;font-size:14px;">${groupSize} attendee${groupSize === 1 ? "" : "s"}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Venue:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}, ${safeCity}, ${safeState}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Travel &amp; Setup Fee:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">$65.00 (flat)</td>
        </tr>
      </table>

      <p style="margin:24px 0;">
        <a href="${adminLink}"
           style="display:inline-block;background:#dc2626;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;font-size:15px;font-weight:600;">
          Review Request →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        This request was submitted through the SuperHeroCPR customer portal.
        Log in to the admin panel to approve or reject it.
      </p>
    `),
  };
}

// ── 17. Customer-Requested Class — Customer submission confirmation ─────────────

/**
 * Sent to the customer immediately after they submit a class request.
 * Confirms we received it and sets expectations for next steps.
 * Triggered by: POST /api/class-requests
 * @param firstName     - Customer's first name.
 * @param className     - Name of the requested class type.
 * @param preferredDate - ISO date string (YYYY-MM-DD) of the preferred class date.
 * @param venueName     - Name of the customer's requested venue.
 */
export function classRequestCustomerConfirmEmail({
  firstName,
  className,
  preferredDate,
  venueName,
}: {
  firstName: string;
  className: string;
  preferredDate: string;
  venueName: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());

  const formattedDate = new Date(preferredDate + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return {
    subject: "We received your class request — SuperHeroCPR",
    html: wrapEmail(`
      <h1>We Got Your Request, ${safeFirstName}!</h1>
      <p>Thank you for requesting a SuperHeroCPR class. Here's a summary of what you submitted:</p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0 24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:140px;">Class:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Preferred Date:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Venue:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}</td>
        </tr>
      </table>

      <p>Our team will review your request and follow up within <strong>1–2 business days</strong>.
         Once approved, we'll match you with an instructor and send you the confirmed class details.</p>

      <p>Questions? Reach us at:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>

      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 18. Customer-Requested Class — Approved notification to customer ───────────

/**
 * Sent to the customer when an admin approves their class request.
 * Lets them know an instructor will be assigned and more details are coming.
 * Triggered by: POST /api/class-requests/[id]/approve
 * @param firstName     - Customer's first name.
 * @param className     - Name of the approved class type.
 * @param confirmedDate - ISO date string of the confirmed class date.
 * @param venueName     - Name of the confirmed venue.
 */
export function classRequestApprovedCustomerEmail({
  firstName,
  className,
  confirmedDate,
  venueName,
}: {
  firstName: string;
  className: string;
  confirmedDate: string;
  venueName: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());

  const formattedDate = new Date(confirmedDate + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return {
    subject: "Your class request has been approved! — SuperHeroCPR",
    html: wrapEmail(`
      <h1>Great News, ${safeFirstName}!</h1>
      <p>Your class request has been <strong>approved</strong>. Here are the confirmed details:</p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0 24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:140px;">Class:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Venue:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}</td>
        </tr>
      </table>

      <p>We're now matching you with an available instructor.
         You'll receive another email once an instructor has confirmed they'll teach your class.</p>

      <p>Questions? We're here:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>

      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 19. Customer-Requested Class — Rejected notification to customer ───────────

/**
 * Sent to the customer when an admin rejects their class request.
 * Includes the rejection reason and an invitation to contact us.
 * Triggered by: POST /api/class-requests/[id]/reject
 * @param firstName - Customer's first name.
 * @param className - Name of the requested class type.
 * @param reason    - Staff-provided reason for the rejection.
 */
export function classRequestRejectedCustomerEmail({
  firstName,
  className,
  reason,
}: {
  firstName: string;
  className: string;
  reason: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeClass = escapeHtml(className.trim());
  const safeReason = escapeHtml(reason.trim());

  return {
    subject: "Update on your class request — SuperHeroCPR",
    html: wrapEmail(`
      <h1>An Update on Your Request</h1>
      <p>Hi ${safeFirstName},</p>
      <p>Unfortunately, we're unable to fulfill your request for a <strong>${safeClass}</strong> class at this time.</p>

      <div style="background:#fef2f2;border-left:4px solid #dc2626;padding:12px 16px;margin:16px 0;border-radius:0 6px 6px 0;">
        <p style="margin:0;font-size:14px;color:#7f1d1d;"><strong>Reason:</strong> ${safeReason}</p>
      </div>

      <p>We'd love to find another way to help. You can:</p>
      <ul>
        <li><a href="https://superherocpr.com/book" style="color:#dc2626;">Book a scheduled class near you</a></li>
        <li>Contact us to discuss other options</li>
      </ul>

      <p>Reach us at:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>

      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 20. Customer-Requested Class — Instructor opportunity notification ──────────

/**
 * Sent to all active instructors when a customer-requested class is approved and needs
 * an instructor. First instructor to click Accept gets the class (first-come-first-serve).
 * Triggered by: POST /api/class-requests/[id]/approve
 * @param className         - Name of the class type.
 * @param confirmedDate     - ISO date string of the class date.
 * @param preferredTimeLabel - Human-readable time preference label.
 * @param groupSize         - Estimated number of attendees.
 * @param venueName         - Name of the customer's venue.
 * @param venueCity         - City of the venue.
 * @param venueState        - State of the venue.
 * @param sessionId         - UUID of the created class_sessions row.
 * @param baseUrl           - App base URL for constructing the accept link.
 */
export function instructorClassOpportunityEmail({
  className,
  confirmedDate,
  preferredTimeLabel,
  groupSize,
  venueName,
  venueCity,
  venueState,
  sessionId,
  baseUrl,
}: {
  className: string;
  confirmedDate: string;
  preferredTimeLabel: string;
  groupSize: number;
  venueName: string;
  venueCity: string;
  venueState: string;
  sessionId: string;
  baseUrl: string;
}): EmailContent {
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());
  const safeCity = escapeHtml(venueCity.trim());
  const safeState = escapeHtml(venueState.trim());
  const safeTime = escapeHtml(preferredTimeLabel.trim());

  const formattedDate = new Date(confirmedDate + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const acceptLink = `${baseUrl}/admin/sessions/${sessionId}`;

  return {
    subject: `New Class Available — ${className.trim()} on ${formattedDate} (First Come, First Serve)`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">New Class Opportunity!</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:8px;">
        A customer has requested a class at their location. The first instructor to accept gets it.
      </p>
      <p style="font-size:14px;font-weight:600;color:#dc2626;margin-bottom:24px;">⚡ First come, first serve — act quickly!</p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">Class Type:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Preferred Time:</td>
          <td style="padding:6px 0;font-size:14px;">${safeTime}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Group Size:</td>
          <td style="padding:6px 0;font-size:14px;">${groupSize} attendee${groupSize === 1 ? "" : "s"}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Location:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}, ${safeCity}, ${safeState}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Travel &amp; Setup Fee:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;color:#059669;">+$65.00 included</td>
        </tr>
      </table>

      <p style="margin:24px 0;">
        <a href="${acceptLink}"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          View &amp; Accept This Class →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        Log in to the admin panel and click "Accept to Teach" on the session detail page.
        If another instructor accepts first, the button will no longer be available.
      </p>
    `),
  };
}

// ── 21. Customer-Requested Class — Instructor accepted notification to admins ───

/**
 * Sent to all super_admin and manager profiles when an instructor accepts a
 * customer-requested class session.
 * Triggered by: POST /api/sessions/[id]/accept-teach
 * @param instructorName - Full name of the instructor who accepted.
 * @param className      - Name of the class type.
 * @param sessionDate    - ISO date string of the session.
 * @param venueName      - Name of the venue.
 * @param venueCity      - City of the venue.
 * @param venueState     - State of the venue.
 * @param sessionId      - UUID of the class session, used to build the admin link.
 * @param baseUrl        - App base URL for constructing the session link.
 */
export function instructorAcceptedAdminEmail({
  instructorName,
  className,
  sessionDate,
  venueName,
  venueCity,
  venueState,
  sessionId,
  baseUrl,
}: {
  instructorName: string;
  className: string;
  sessionDate: string;
  venueName: string;
  venueCity: string;
  venueState: string;
  sessionId: string;
  baseUrl: string;
}): EmailContent {
  const safeInstructor = escapeHtml(instructorName.trim());
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());
  const safeCity = escapeHtml(venueCity.trim());
  const safeState = escapeHtml(venueState.trim());

  const formattedDate = formatClassDateTimeLong(sessionDate);

  const sessionLink = `${baseUrl}/admin/sessions/${sessionId}`;

  return {
    subject: `${instructorName.trim()} accepted a class — ${className.trim()}`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Instructor Accepted!</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">
        An instructor has accepted a customer-requested class. No further action is needed unless you want to make changes.
      </p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">Instructor:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeInstructor}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Class Type:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date &amp; Time:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate} ET</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Location:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}, ${safeCity}, ${safeState}</td>
        </tr>
      </table>

      <p style="margin:24px 0;">
        <a href="${sessionLink}"
           style="display:inline-block;background:#111827;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;font-size:15px;font-weight:600;">
          View Session →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        You can reassign the instructor or make other changes from the session detail page in the admin panel.
      </p>
    `),
  };
}

// ── 22. Customer-Requested Class — Instructor confirmed notification to customer ──

/**
 * Sent to the customer as soon as an instructor accepts their class request.
 * Fulfils the promise made in classRequestApprovedCustomerEmail ("you'll
 * receive another email once an instructor has confirmed"). Payment details
 * follow separately via the invoice email, since invoicing can fail
 * independently of instructor assignment.
 * Triggered by: POST /api/sessions/[id]/accept-teach
 * @param firstName      - Customer's first name.
 * @param instructorName - Full name of the instructor who accepted.
 * @param className      - Name of the class type.
 * @param sessionDate    - ISO datetime string of the class.
 * @param venueName      - Name of the venue.
 * @param venueCity      - City of the venue.
 * @param venueState     - State of the venue.
 */
export function instructorConfirmedCustomerEmail({
  firstName,
  instructorName,
  className,
  sessionDate,
  venueName,
  venueCity,
  venueState,
}: {
  firstName: string;
  instructorName: string;
  className: string;
  sessionDate: string;
  venueName: string;
  venueCity: string;
  venueState: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeInstructor = escapeHtml(instructorName.trim());
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());
  const safeCity = escapeHtml(venueCity.trim());
  const safeState = escapeHtml(venueState.trim());

  const formattedDate = formatClassDateTimeLong(sessionDate);

  return {
    subject: `An instructor has been confirmed for your ${className.trim()} class!`,
    html: wrapEmail(`
      <h1>Great News, ${safeFirstName}!</h1>
      <p><strong>${safeInstructor}</strong> has been confirmed as your instructor. Here are your class details:</p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0 24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:140px;">Class:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Instructor:</td>
          <td style="padding:6px 0;font-size:14px;">${safeInstructor}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date &amp; Time:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate} ET</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Venue:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}, ${safeCity}, ${safeState}</td>
        </tr>
      </table>

      <p>You'll receive a separate invoice email shortly with payment instructions to confirm your class.</p>

      <p>Questions? We're here:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>

      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 23. Invoice payment confirmed notification to customer ────────────────────

/**
 * Sent to the invoice recipient once their invoice is marked paid — the only
 * customer-facing confirmation that payment was received (PayPal's own
 * generic receipt does not include class/roster specifics). Includes the
 * roster-upload link for group invoices, since attendee info is still needed
 * ahead of class day.
 * Triggered by: markInvoicePaidAndNotify() (lib/invoice-actions.ts), called
 * from both POST /api/invoices/mark-paid and the PayPal paid-invoice webhook.
 * @param recipientName - Name of the invoice recipient.
 * @param invoiceNumber - Invoice number.
 * @param invoiceType   - "individual" or "group" — gates the roster-upload section.
 * @param className     - Name of the CPR class.
 * @param classDate     - ISO date string for the class.
 * @param totalAmount   - Amount paid, in dollars.
 */
export function invoicePaymentConfirmedCustomerEmail({
  recipientName,
  invoiceNumber,
  invoiceType,
  className,
  classDate,
  totalAmount,
}: {
  recipientName: string;
  invoiceNumber: string;
  invoiceType: "individual" | "group";
  className: string;
  classDate: string;
  totalAmount: number;
}): EmailContent {
  const formattedDate = formatClassDate(classDate);

  const formattedAmount = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(totalAmount);

  // Group invoices need an attendee roster ahead of class day — same link and
  // copy pattern as invoiceEmail()'s pre-payment roster prompt.
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "https://superherocpr.com";
  const rosterSection =
    invoiceType === "group"
      ? `<hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
         <p style="font-size:14px;color:#374151;font-weight:600;">One more thing — your attendee roster</p>
         <p style="font-size:14px;color:#6b7280;">
           If you haven't already, submit your list of attendees so we can prepare for class day.
         </p>
         <p>
           <a href="${baseUrl}/submit-roster?invoice=${encodeURIComponent(invoiceNumber.trim())}"
              style="display:inline-block;background:#dc2626;color:white;padding:10px 20px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:600;">
             Submit Your Roster →
           </a>
         </p>`
      : "";

  return {
    subject: `Payment received — Invoice ${invoiceNumber}`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Payment Confirmed!</h1>
      <p>Hi ${escapeHtml(recipientName.trim())},</p>
      <p>We've received your payment for invoice <strong>${escapeHtml(invoiceNumber.trim())}</strong>. Your class is confirmed.</p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0 24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:140px;">Class:</td>
          <td style="padding:6px 0;font-size:14px;">${escapeHtml(className.trim())}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Amount Paid:</td>
          <td style="padding:6px 0;font-size:16px;font-weight:700;color:#111827;">${formattedAmount}</td>
        </tr>
      </table>

      ${rosterSection}

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        Questions about your invoice? Reply to this email or call us at (813) 966-3969.
      </p>
    `),
  };
}

// ── 24. Open Opportunity — Session cancelled, notify admins/managers ───────────

/**
 * Sent to all admin/manager profiles when a session is cancelled.
 * Triggered by: POST /api/sessions/[id]/cancel
 * @param className       - Name of the class type.
 * @param sessionDate     - ISO datetime string of the session.
 * @param venueName       - Name of the venue.
 * @param cancelledByName - Full name of whoever cancelled it.
 * @param reason          - Cancellation reason provided by the canceller.
 * @param sessionId       - UUID of the session, for the admin link.
 * @param baseUrl         - App base URL for constructing the session link.
 */
export function sessionCancelledAdminEmail({
  className,
  sessionDate,
  venueName,
  cancelledByName,
  reason,
  sessionId,
  baseUrl,
}: {
  className: string;
  sessionDate: string;
  venueName: string;
  cancelledByName: string;
  reason: string;
  sessionId: string;
  baseUrl: string;
}): EmailContent {
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());
  const safeCancelledBy = escapeHtml(cancelledByName.trim());
  const safeReason = escapeHtml(reason.trim());

  const formattedDate = formatClassDateTimeLong(sessionDate);

  const sessionLink = `${baseUrl}/admin/sessions/${sessionId}`;

  return {
    subject: `Class cancelled — ${className.trim()} on ${formattedDate}`,
    html: wrapEmail(`
      <h1>A Class Was Cancelled</h1>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">Cancelled By:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeCancelledBy}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Class Type:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date &amp; Time:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate} ET</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Location:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Reason:</td>
          <td style="padding:6px 0;font-size:14px;">${safeReason}</td>
        </tr>
      </table>

      <p>This class is now an open opportunity — any active instructor can claim it. Enrolled students
         and all instructors have been notified. If nobody claims it within 48 hours of the start time,
         you'll get a follow-up reminder.</p>

      <p style="margin:24px 0;">
        <a href="${sessionLink}"
           style="display:inline-block;background:#111827;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;font-size:15px;font-weight:600;">
          View Session →
        </a>
      </p>
    `),
  };
}

// ── 25. Open Opportunity — Broadcast to instructors ─────────────────────────────

/**
 * Sent to every active instructor/manager/super_admin when a session is cancelled
 * and reopened as a claimable opportunity. First to claim it gets it.
 * Triggered by: POST /api/sessions/[id]/cancel
 * @param className   - Name of the class type.
 * @param sessionDate - ISO datetime string of the session.
 * @param venueName   - Name of the venue.
 * @param venueCity   - City of the venue.
 * @param venueState  - State of the venue.
 * @param sessionId   - UUID of the session, for the claim link.
 * @param baseUrl     - App base URL for constructing the claim link.
 */
export function openOpportunityInstructorEmail({
  className,
  sessionDate,
  venueName,
  venueCity,
  venueState,
  sessionId,
  baseUrl,
}: {
  className: string;
  sessionDate: string;
  venueName: string;
  venueCity: string;
  venueState: string;
  sessionId: string;
  baseUrl: string;
}): EmailContent {
  const safeClass = escapeHtml(className.trim());
  const safeVenue = escapeHtml(venueName.trim());
  const safeCity = escapeHtml(venueCity.trim());
  const safeState = escapeHtml(venueState.trim());

  const formattedDate = formatClassDateTimeLong(sessionDate);

  const claimLink = `${baseUrl}/admin/sessions/${sessionId}`;

  return {
    subject: `Open Class Opportunity — ${className.trim()} on ${formattedDate} (First Come, First Serve)`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">A Class Needs a New Instructor</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:8px;">
        A previously scheduled class was cancelled and is open for any instructor to claim.
      </p>
      <p style="font-size:14px;font-weight:600;color:#dc2626;margin-bottom:24px;">⚡ First come, first serve — act quickly!</p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">Class Type:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date &amp; Time:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate} ET</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Original Location:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}, ${safeCity}, ${safeState}</td>
        </tr>
      </table>

      <p style="margin:24px 0;">
        <a href="${claimLink}"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          View &amp; Claim This Class →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        Log in to the admin panel and click "Claim This Class" on the session detail page, choosing the
        location you'll teach from. If another instructor claims it first, the button will no longer be available.
      </p>
    `),
  };
}

// ── 26. Open Opportunity — Session claimed, notify students ────────────────────

/**
 * Sent to every student booked into a session once another instructor claims it.
 * Triggered by: POST /api/sessions/[id]/claim
 * @param firstName          - Student's first name.
 * @param className          - Name of the class type.
 * @param sessionDate        - ISO datetime string of the session.
 * @param newInstructorName  - Full name of the instructor who claimed the class.
 * @param newInstructorPhone - Contact phone for the new instructor, or null if not on file.
 * @param newVenueName       - Name of the new venue.
 * @param newVenueCity       - City of the new venue.
 * @param newVenueState      - State of the new venue.
 */
export function sessionClaimedStudentEmail({
  firstName,
  className,
  sessionDate,
  newInstructorName,
  newInstructorPhone,
  newVenueName,
  newVenueCity,
  newVenueState,
}: {
  firstName: string;
  className: string;
  sessionDate: string;
  newInstructorName: string;
  newInstructorPhone: string | null;
  newVenueName: string;
  newVenueCity: string;
  newVenueState: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeClass = escapeHtml(className.trim());
  const safeInstructor = escapeHtml(newInstructorName.trim());
  const safeVenue = escapeHtml(newVenueName.trim());
  const safeCity = escapeHtml(newVenueCity.trim());
  const safeState = escapeHtml(newVenueState.trim());
  const safePhone = newInstructorPhone ? escapeHtml(newInstructorPhone.trim()) : null;

  const formattedDate = formatClassDateTimeLong(sessionDate);

  return {
    subject: `Good news — your class has a new instructor (${className.trim()})`,
    html: wrapEmail(`
      <h1>Good News, ${safeFirstName}!</h1>
      <p>Your class is back on. A new instructor has been assigned:</p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0 24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">Class:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date &amp; Time:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate} ET</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Instructor:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeInstructor}${safePhone ? ` — ${safePhone}` : ""}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Location:</td>
          <td style="padding:6px 0;font-size:14px;">${safeVenue}, ${safeCity}, ${safeState}</td>
        </tr>
      </table>

      <p>Please note the location may have changed — double-check the address above before you head out.</p>

      <p>Questions? We're here:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>

      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 27. Open Opportunity — Session claimed, notify admins/managers ─────────────

/**
 * Sent to all admin/manager profiles when a cancelled session is claimed by a new instructor.
 * Triggered by: POST /api/sessions/[id]/claim
 * @param className          - Name of the class type.
 * @param sessionDate        - ISO datetime string of the session.
 * @param newInstructorName  - Full name of the claiming instructor.
 * @param sessionId          - UUID of the session, for the admin link.
 * @param baseUrl            - App base URL for constructing the session link.
 */
export function sessionClaimedAdminEmail({
  className,
  sessionDate,
  newInstructorName,
  sessionId,
  baseUrl,
}: {
  className: string;
  sessionDate: string;
  newInstructorName: string;
  sessionId: string;
  baseUrl: string;
}): EmailContent {
  const safeClass = escapeHtml(className.trim());
  const safeInstructor = escapeHtml(newInstructorName.trim());

  const formattedDate = formatClassDateTimeLong(sessionDate);

  const sessionLink = `${baseUrl}/admin/sessions/${sessionId}`;

  return {
    subject: `${newInstructorName.trim()} claimed a cancelled class — ${className.trim()}`,
    html: wrapEmail(`
      <h1>Open Class Claimed</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">
        A previously cancelled class has a new instructor. No action needed unless you want to make changes.
      </p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;width:160px;">New Instructor:</td>
          <td style="padding:6px 0;font-size:14px;font-weight:600;">${safeInstructor}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Class Type:</td>
          <td style="padding:6px 0;font-size:14px;">${safeClass}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Date &amp; Time:</td>
          <td style="padding:6px 0;font-size:14px;">${formattedDate} ET</td>
        </tr>
      </table>

      <p style="margin:24px 0;">
        <a href="${sessionLink}"
           style="display:inline-block;background:#111827;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;font-size:15px;font-weight:600;">
          View Session →
        </a>
      </p>
    `),
  };
}

// ── 28. Open Opportunity — 48hr unclaimed escalation digest to super admins ────

/** One still-unclaimed session listed in the escalation digest email. */
export interface UnclaimedOpportunitySummary {
  sessionId: string;
  className: string;
  sessionDate: string;
  venueName: string;
}

/**
 * Sent to all super_admin profiles as a digest when one or more cancelled
 * sessions remain unclaimed within 48 hours of their start time. Pure
 * notification — a super_admin must decide what to do manually.
 * Triggered by: POST /api/sessions/notify-unclaimed-opportunities (cron)
 * @param sessions - The still-unclaimed sessions to list.
 * @param baseUrl  - App base URL for constructing session links.
 */
export function unclaimedOpportunityEscalationEmail({
  sessions,
  baseUrl,
}: {
  sessions: UnclaimedOpportunitySummary[];
  baseUrl: string;
}): EmailContent {
  const rows = sessions
    .map((s) => {
      const safeClass = escapeHtml(s.className.trim());
      const safeVenue = escapeHtml(s.venueName.trim());
      const formattedDate = formatClassDateTimeShort(s.sessionDate);
      const link = `${baseUrl}/admin/sessions/${s.sessionId}`;
      return `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;font-size:14px;">
            <a href="${link}" style="font-weight:600;">${safeClass}</a><br/>
            <span style="color:#6b7280;font-size:13px;">${formattedDate} ET &middot; ${safeVenue}</span>
          </td>
        </tr>`;
    })
    .join("");

  return {
    subject: `Action needed — ${sessions.length} unclaimed class${sessions.length === 1 ? "" : "es"} starting soon`,
    html: wrapEmail(`
      <h1>Unclaimed Classes Starting Soon</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:16px;">
        The following cancelled classes are still unclaimed and start within 48 hours.
        No instructor has picked them up yet — this needs a decision.
      </p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        ${rows}
      </table>

      <p style="font-size:13px;color:#6b7280;">
        Nothing happens automatically here. Review each session and decide whether to keep waiting,
        cancel it outright, or manually assign someone.
      </p>
    `),
  };
}

// ── 29. Class Assistant — Enrollment threshold reached, notify instructor ──────

/**
 * Sent once to the assigned instructor when a BLS/ACLS class reaches 9 paid
 * students and no assistant has been assigned yet. One-time send — the
 * caller stamps class_sessions.assistant_reminder_sent_at to guarantee this
 * never fires twice for the same session.
 * Triggered by: lib/assistant-reminder.ts, called from
 * POST /api/bookings/confirm and POST /api/bookings/confirm-free after the
 * booking that crosses the threshold is created.
 * @param instructorName - Full name of the assigned instructor.
 * @param className      - Name of the class type (e.g. "BLS Provider").
 * @param sessionDate    - ISO datetime string of the session start.
 * @param studentCount   - Current paid enrollment count.
 * @param sessionId      - UUID of the class_sessions row, for the admin link.
 * @param baseUrl        - App base URL for constructing the session link.
 */
export function assistantNeededEmail({
  instructorName,
  className,
  sessionDate,
  studentCount,
  sessionId,
  baseUrl,
}: {
  instructorName: string;
  className: string;
  sessionDate: string;
  studentCount: number;
  sessionId: string;
  baseUrl: string;
}): EmailContent {
  const safeInstructor = escapeHtml(instructorName.trim());
  const safeClass = escapeHtml(className.trim());

  const formattedDate = formatClassDateTimeLong(sessionDate);

  const sessionLink = `${baseUrl}/admin/sessions/${sessionId}`;

  return {
    subject: `Assistant needed — ${className.trim()} on ${formattedDate}`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">You Need an Assistant for This Class</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">Hi ${safeInstructor},</p>

      <p style="font-size:14px;color:#374151;margin-bottom:16px;">
        Your <strong>${safeClass}</strong> class on <strong>${formattedDate}</strong> now has
        <strong>${studentCount} paid students</strong>. Classes of this size require an in-room
        assistant — please arrange one before class day.
      </p>

      <p style="margin:24px 0;">
        <a href="${sessionLink}"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          Add an Assistant →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        You can assign another instructor from the dropdown, or enter the name of someone
        outside the platform. The assistant is for documentation only and does not affect payout.
      </p>
    `),
  };
}

// ── 30. Payout denied — super admin alert ─────────────────────────────────────────

/**
 * Sent to all super_admins when a PayPal payout batch is denied after PayPal had
 * already accepted it, so the returned funds are noticed the same day rather
 * than whenever somebody next opens the payouts page.
 * Triggered by: POST /api/webhooks/paypal-payouts and POST /api/payouts/sync
 * via lib/payout-notify.ts.
 * @param senderBatchId  - Our sender_batch_id for the denied batch.
 * @param paypalBatchId  - PayPal's payout_batch_id, when known.
 * @param totalAmount    - Total dollar amount that was returned.
 * @param itemCount      - Number of instructor payouts affected.
 * @param paypalStatus   - Raw PayPal batch status that triggered the alert.
 * @param baseUrl        - App base URL for the admin link.
 */
export function payoutDeniedAdminEmail({
  senderBatchId,
  paypalBatchId,
  totalAmount,
  itemCount,
  paypalStatus,
  baseUrl,
}: {
  senderBatchId: string;
  paypalBatchId: string | null;
  totalAmount: number;
  itemCount: number;
  paypalStatus: string;
  baseUrl: string;
}): EmailContent {
  const safeSender = escapeHtml(senderBatchId);
  const safePaypal = paypalBatchId ? escapeHtml(paypalBatchId) : "not recorded";
  const safeStatus = escapeHtml(paypalStatus);
  const amount = totalAmount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });

  return {
    subject: `Action needed: PayPal denied a ${amount} instructor payout`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">PayPal Denied an Instructor Payout</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">The money was returned to the business account. No instructor was paid.</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #fecaca;background:#fef2f2;border-radius:6px;margin-bottom:20px;">
        <tr><td style="padding:16px;">
          <p style="margin:0 0 8px 0;font-size:14px;color:#374151;"><strong>Amount returned:</strong> ${amount}</p>
          <p style="margin:0 0 8px 0;font-size:14px;color:#374151;"><strong>Instructors affected:</strong> ${itemCount}</p>
          <p style="margin:0 0 8px 0;font-size:14px;color:#374151;"><strong>PayPal status:</strong> ${safeStatus}</p>
          <p style="margin:0 0 8px 0;font-size:14px;color:#374151;"><strong>Batch id:</strong> ${safeSender}</p>
          <p style="margin:0;font-size:14px;color:#374151;"><strong>PayPal batch:</strong> ${safePaypal}</p>
        </td></tr>
      </table>

      <p style="font-size:14px;color:#374151;margin-bottom:16px;">
        These earnings are back in the payable queue automatically. Before resending, find out
        why PayPal refused it — the usual causes are a risk review on the account, insufficient
        available balance at the moment of processing, or an account limitation. Resending
        without fixing the cause will normally be denied again.
      </p>

      <p style="margin:24px 0;">
        <a href="${baseUrl}/admin/payouts"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          Review Payouts →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        Check the PayPal dashboard and your PayPal notification email for the specific denial
        reason — it is not returned through the API.
      </p>
    `),
  };
}

// ── 31. Payout batches stuck — super admin digest ─────────────────────────────────

/** One payout batch summarized inside the stuck-batch digest email. */
export interface PayoutStuckDigestBatch {
  senderBatchId: string;
  status: string;
  totalAmount: number;
  itemCount: number;
  createdAt: string;
  denialReason: string | null;
}

/**
 * Sent to all super_admins for every payout batch still sitting in
 * needs_review, denied, or failed that hasn't been actioned. Unlike
 * payoutDeniedAdminEmail (fired once, at the moment of denial), this is a
 * recurring sweep — reconciliation only alerts on the transition into denied,
 * so a batch nobody actions after that first email would otherwise go silent.
 * Triggered by: POST /api/payouts/alert-stuck (daily cron, migration 0050)
 * via lib/payout-notify.ts.
 * @param batches - Unresolved batches to list, newest first.
 * @param baseUrl - App base URL for the admin link.
 */
export function payoutStuckDigestAdminEmail({
  batches,
  baseUrl,
}: {
  batches: PayoutStuckDigestBatch[];
  baseUrl: string;
}): EmailContent {
  const rows = batches
    .map((batch) => {
      const amount = batch.totalAmount.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
      });
      const ageDays = Math.floor(
        (Date.now() - new Date(batch.createdAt).getTime()) / (1000 * 60 * 60 * 24)
      );
      const safeSender = escapeHtml(batch.senderBatchId);
      const safeStatus = escapeHtml(batch.status);
      const safeReason = batch.denialReason ? escapeHtml(batch.denialReason) : "—";
      return `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${safeSender}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${safeStatus}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${amount}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${batch.itemCount}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${ageDays}d</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${safeReason}</td>
        </tr>`;
    })
    .join("");

  return {
    subject: `Action needed: ${batches.length} payout batch${batches.length === 1 ? "" : "es"} need review`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Payout Batches Need Review</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">
        These batches are sitting in needs_review, denied, or failed and haven't been actioned yet.
        This is a recurring reminder — it will keep sending until each batch is released, resent, or resolved.
      </p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:20px;">
        <thead>
          <tr style="background:#fef2f2;">
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;">Batch</th>
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;">Status</th>
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;">Amount</th>
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;">Instructors</th>
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;">Age</th>
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;">Reason</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <p style="margin:24px 0;">
        <a href="${baseUrl}/admin/payouts"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          Review Payouts →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        Release a batch that never reached PayPal, mark one denied, or resend it as a new batch from the Payouts page.
      </p>
    `),
  };
}

// ── 32. Instructor payout sent ────────────────────────────────────────────────────

/**
 * Sent to an instructor once PayPal confirms their payout was delivered.
 * Only sent on confirmed delivery, never on submission, so it never tells an
 * instructor they were paid when the batch was later denied.
 * Triggered by: lib/payout-notify.ts during payout reconciliation.
 * @param firstName    - Instructor's first name.
 * @param amount       - Dollar amount delivered.
 * @param payoutEmail  - PayPal address the money was sent to.
 * @param baseUrl      - App base URL for the earnings link.
 */
export function instructorPayoutSentEmail({
  firstName,
  amount,
  payoutEmail,
  baseUrl,
}: {
  firstName: string;
  amount: number;
  payoutEmail: string;
  baseUrl: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeEmail = escapeHtml(payoutEmail.trim());
  const formatted = amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });

  return {
    subject: `Your SuperHeroCPR payout of ${formatted} has been sent`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Your Payout Has Been Sent</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">Hi ${safeFirstName},</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:6px;margin-bottom:20px;">
        <tr><td style="padding:20px;text-align:center;">
          <p style="margin:0 0 4px 0;font-size:13px;color:#6b7280;">Amount sent</p>
          <p style="margin:0;font-size:28px;font-weight:700;color:#15803d;">${formatted}</p>
        </td></tr>
      </table>

      <p style="font-size:14px;color:#374151;margin-bottom:16px;">
        PayPal has confirmed delivery to <strong>${safeEmail}</strong>. It should appear in that
        PayPal account right away.
      </p>

      <p style="margin:24px 0;">
        <a href="${baseUrl}/admin/profile/payment"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          View Payout Settings →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        If you do not see this payout in your PayPal account, or the address above is wrong,
        contact SuperHeroCPR and update your payout email in your profile.
      </p>
    `),
  };
}

/**
 * Sent to an instructor when an admin records that they were paid outside PayPal
 * (PayPal denied or failed the payout, so SuperHeroCPR paid them directly).
 * Triggered by: POST /api/payouts/manual-settle via notifyInstructorManualPayout.
 * @param firstName - Instructor's first name.
 * @param amount - Dollar amount paid.
 * @param methodLabel - Plain-English payment method, e.g. "Zelle".
 * @param reference - Confirmation number, check number, or short description.
 * @param paidOn - ISO date (YYYY-MM-DD) the payment was sent.
 * @param baseUrl - Site origin for the link.
 */
export function instructorManualPayoutEmail({
  firstName,
  amount,
  methodLabel,
  reference,
  paidOn,
  baseUrl,
}: {
  firstName: string;
  amount: number;
  methodLabel: string;
  reference: string;
  paidOn: string;
  baseUrl: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeMethod = escapeHtml(methodLabel.trim());
  const safeReference = escapeHtml(reference.trim());
  const formatted = amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
  const [year, month, day] = paidOn.split("-").map(Number);
  const formattedDate = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  return {
    subject: `Your SuperHeroCPR payout of ${formatted} has been paid`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">You Have Been Paid</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">Hi ${safeFirstName},</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:6px;margin-bottom:20px;">
        <tr><td style="padding:20px;text-align:center;">
          <p style="margin:0 0 4px 0;font-size:13px;color:#6b7280;">Amount paid</p>
          <p style="margin:0;font-size:28px;font-weight:700;color:#15803d;">${formatted}</p>
        </td></tr>
      </table>

      <p style="font-size:14px;color:#374151;margin-bottom:16px;">
        We paid you directly by <strong>${safeMethod}</strong> on <strong>${formattedDate}</strong>
        instead of through PayPal. Reference: <strong>${safeReference}</strong>.
      </p>

      <p style="margin:24px 0;">
        <a href="${baseUrl}/admin/profile/payment"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          View Your Earnings →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        If you did not receive this payment, contact SuperHeroCPR right away.
      </p>
    `),
  };
}

// ── 33. Booking cancelled by admin ────────────────────────────────────────────


/**
 * Sent to a student when an admin removes them from a class session.
 * Triggered by: removeBookingFromSession server action (admin session detail page).
 * @param firstName - Student's first name.
 * @param className - Name of the class type (e.g. "BLS Provider").
 * @param startsAt  - ISO datetime string of the session start.
 */
export function bookingCancelledEmail({
  firstName,
  className,
  startsAt,
}: {
  firstName: string;
  className: string;
  startsAt: string;
}): EmailContent {
  const safeFirstName = escapeHtml(firstName.trim());
  const safeClassName = escapeHtml(className.trim());

  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  return {
    subject: `Your booking for ${className.trim()} has been cancelled`,
    html: wrapEmail(`
      <h1>Your Booking Has Been Cancelled</h1>
      <p>Hi ${safeFirstName},</p>
      <p>Your booking for the following class has been cancelled by a SuperHeroCPR administrator:</p>
      <table cellpadding="6" style="margin:12px 0;">
        <tr><td><strong>Class:</strong></td><td>${safeClassName}</td></tr>
        <tr><td><strong>Date:</strong></td><td>${formattedDate}</td></tr>
        <tr><td><strong>Time:</strong></td><td>${formattedTime}</td></tr>
      </table>
      <p>If you believe this was a mistake or have questions, please contact us:</p>
      <ul>
        <li>Phone: <a href="tel:+18139663969">(813) 966-3969</a></li>
        <li>Email: <a href="mailto:contact@superherocpr.com">contact@superherocpr.com</a></li>
      </ul>
      <p>We hope to see you in a future class!</p>
      <p>— The SuperHeroCPR Team</p>
    `),
  };
}

// ── 34. Instructor new booking notification ────────────────────────────────────

/**
 * Sent to the class instructor when a student books their session.
 * Triggered by: POST /api/bookings/confirm, /api/bookings/confirm-free,
 *   and POST /api/customers/[id]/add-booking.
 * @param instructorFirstName - Instructor's first name.
 * @param customerName        - Full name of the student who booked.
 * @param className           - Name of the class type (e.g. "BLS Provider").
 * @param startsAt            - ISO datetime string of the session start.
 * @param locationName        - Venue name.
 * @param source              - How the booking was created: 'online' | 'promo' | 'manual'.
 */
export function instructorBookingNotificationEmail({
  instructorFirstName,
  customerName,
  className,
  startsAt,
  locationName,
  source,
}: {
  instructorFirstName: string | null;
  customerName: string;
  className: string;
  startsAt: string;
  locationName: string;
  source: "online" | "promo" | "manual";
}): EmailContent {
  const safeInstructor = escapeHtml(instructorFirstName?.trim() ?? "Instructor");
  const safeCustomer  = escapeHtml(customerName.trim());
  const safeClass     = escapeHtml(className.trim());
  const safeLoc       = escapeHtml(locationName.trim());

  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  const sourceNote =
    source === "manual"
      ? `<p style="font-size:13px;color:#6b7280;margin:16px 0 0 0;">This booking was added manually by a SuperHeroCPR staff member.</p>`
      : source === "promo"
      ? `<p style="font-size:13px;color:#6b7280;margin:16px 0 0 0;">This student booked using a promotional code.</p>`
      : "";

  return {
    subject: `New booking — ${className.trim()} on ${formattedDate}`,
    html: wrapEmail(`
      <h1>New Student Booked Your Class</h1>
      <p>Hi ${safeInstructor},</p>
      <p>A student just booked a spot in one of your upcoming classes.</p>
      <table cellpadding="6" style="margin:16px 0;">
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Student</td><td><strong>${safeCustomer}</strong></td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Class</td><td>${safeClass}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Date</td><td>${formattedDate}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Time</td><td>${formattedTime} ET</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Location</td><td>${safeLoc}</td></tr>
      </table>
      ${sourceNote}
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 35. Daily operations summary — admin morning digest ────────────────────────

/** One row of revenue broken down by payment type in the daily digest. */
export interface DailySummaryRevenue {
  type: string;
  count: number;
  total: number;
}

/** One booking line in the daily digest. */
export interface DailySummaryBooking {
  customerName: string;
  instructorName: string;
  classType: string;
  classDate: string;
  location: string;
}

/** One class request line in the daily digest. */
export interface DailySummaryClassRequest {
  requesterName: string;
  classType: string;
  preferredDate: string;
  timeOfDay: string;
  groupSize: number;
  city: string;
  state: string;
  status: string;
}

/** One contact form submission line in the daily digest. */
export interface DailySummaryContact {
  name: string;
  inquiryType: string;
}

/** One class running today in the daily digest. */
export interface DailySummaryClass {
  classType: string;
  instructorName: string;
  startsAt: string;
  location: string;
  enrolled: number;
  maxCapacity: number;
}

/**
 * Sent to all super_admin and manager users every morning with a summary of
 * the previous day's activity and today's upcoming class schedule.
 * Triggered by: POST /api/admin/daily-summary (daily cron, migration 0053).
 * @param dateLabel                - Human-readable date for yesterday (e.g. "Tuesday, August 5, 2026").
 * @param adminUrl                 - Full URL to the admin dashboard.
 * @param totalRevenue             - Total completed payment amount for yesterday in dollars.
 * @param revenueBreakdown         - Per-type revenue breakdown.
 * @param bookings                 - Bookings created yesterday (non-cancelled only).
 * @param classRequests            - Class requests submitted yesterday.
 * @param contactSubmissions       - Contact form submissions from yesterday.
 * @param todayClasses             - Classes scheduled for today.
 * @param newInvoicesCount         - Number of invoices created yesterday.
 * @param outstandingInvoicesCount - Number of invoices sent but not yet paid.
 * @param outstandingInvoicesTotal - Combined dollar total of all outstanding invoices.
 * @param newCustomersCount        - Number of new customer registrations yesterday.
 * @param health                   - Result of the data-consistency canary (migration 0056).
 * @param cronHealth               - Scheduled-job heartbeat status (migration 0057).
 */
export function dailySummaryEmail({
  dateLabel,
  adminUrl,
  health,
  cronHealth,
  totalRevenue,
  revenueBreakdown,
  bookings,
  classRequests,
  contactSubmissions,
  todayClasses,
  newInvoicesCount,
  outstandingInvoicesCount,
  outstandingInvoicesTotal,
  newCustomersCount,
  pendingClassApprovalsCount,
}: {
  dateLabel: string;
  adminUrl: string;
  health: InvariantSummary;
  cronHealth: CronHealthSummary;
  totalRevenue: number;
  revenueBreakdown: DailySummaryRevenue[];
  bookings: DailySummaryBooking[];
  classRequests: DailySummaryClassRequest[];
  contactSubmissions: DailySummaryContact[];
  todayClasses: DailySummaryClass[];
  newInvoicesCount: number;
  outstandingInvoicesCount: number;
  outstandingInvoicesTotal: number;
  newCustomersCount: number;
  pendingClassApprovalsCount: number;
}): EmailContent {
  const fmtUsd = (n: number): string =>
    n.toLocaleString("en-US", { style: "currency", currency: "USD" });

  const safeAdminUrl = escapeHtml(adminUrl);

  // ── System health banner ─────────────────────────────────────────────────────
  // Three distinct states, and the third is the one that matters most:
  //   healthy      — checks ran, nothing breached
  //   breached     — checks ran, something is wrong
  //   did not run  — zero checks came back, which is NOT the same as "all clear"
  //
  // Rendered LAST, under a "System checks" heading, not at the top. This digest
  // goes to every super_admin and manager, and the owner's call (2026-08-20) was
  // that most recipients do not know what these mean, so leading with them buries
  // the business numbers they actually opened the email for.
  //
  // The tradeoff is real and accepted: a breach is now below the fold. It is not
  // silent — the banner still renders in red, criticals still console.error, and a
  // credential or cron failure escalates independently through the probe alert
  // email and cron_health(). This email is the summary, not the alarm.
  const healthRows = health.breached
    .map((b) => {
      const colour = b.severity === "critical" ? "#dc2626" : "#d97706";
      const label = escapeHtml(b.checkName.replace(/_/g, " "));
      return `
        <tr>
          <td style="padding:6px 10px;border-bottom:1px solid #fee2e2;font-size:13px;color:${colour};font-weight:600;text-transform:capitalize;">${label}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #fee2e2;font-size:13px;color:#374151;">${escapeHtml(b.detail)}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #fee2e2;font-size:13px;color:${colour};font-weight:700;text-align:right;">${b.breachCount}</td>
        </tr>`;
    })
    .join("");

  let healthSection: string;

  if (health.checksRun === 0) {
    healthSection = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:12px 16px;">
            <div style="font-size:14px;font-weight:700;color:#92400e;">Consistency checks did not run</div>
            <div style="font-size:13px;color:#78350f;margin-top:4px;">The health_invariants canary returned nothing. This is not an all-clear &mdash; treat it as an unknown state and check the server logs.</div>
          </td>
        </tr>
      </table>`;
  } else if (health.healthy) {
    healthSection = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:10px 16px;">
            <span style="font-size:13px;font-weight:600;color:#166534;">All ${health.checksRun} data-consistency checks passed.</span>
          </td>
        </tr>
      </table>`;
  } else {
    const headline =
      health.criticalBreaches > 0
        ? `${health.breachedCount} consistency check${health.breachedCount === 1 ? "" : "s"} failed`
        : `${health.breachedCount} consistency warning${health.breachedCount === 1 ? "" : "s"}`;
    const bannerColour = health.criticalBreaches > 0 ? "#dc2626" : "#d97706";
    const bannerBg = health.criticalBreaches > 0 ? "#fef2f2" : "#fffbeb";

    healthSection = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td style="background:${bannerBg};border:1px solid ${bannerColour};border-radius:6px;padding:12px 16px;">
            <div style="font-size:14px;font-weight:700;color:${bannerColour};margin-bottom:8px;">${headline} &mdash; of ${health.checksRun} run</div>
            <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
              <tbody>${healthRows}</tbody>
            </table>
          </td>
        </tr>
      </table>`;
  }

  // ── Scheduled-job heartbeat ──────────────────────────────────────────────────
  // Same three-state logic as the invariants banner. "Overdue" means the job has
  // not reported a successful run within its allowed gap — which pg_cron's own
  // job_run_details cannot tell you, since net.http_post is fire-and-forget.
  const overdueRows = cronHealth.overdue
    .map((j) => {
      const since =
        j.minutesSince === null
          ? "never reported in"
          : j.minutesSince >= 120
          ? `${Math.floor(j.minutesSince / 60)}h ago`
          : `${j.minutesSince}m ago`;
      return `
        <tr>
          <td style="padding:6px 10px;border-bottom:1px solid #fee2e2;font-size:13px;color:#dc2626;font-weight:600;">${escapeHtml(j.jobName)}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #fee2e2;font-size:13px;color:#6b7280;font-family:monospace;">${escapeHtml(j.schedule)}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #fee2e2;font-size:13px;color:#374151;text-align:right;">${escapeHtml(since)}</td>
        </tr>`;
    })
    .join("");

  let cronSection: string;

  if (cronHealth.jobsTracked === 0) {
    cronSection = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:12px 16px;">
            <div style="font-size:14px;font-weight:700;color:#92400e;">Scheduled-job check did not run</div>
            <div style="font-size:13px;color:#78350f;margin-top:4px;">cron_health() returned nothing. Treat as an unknown state, not an all-clear.</div>
          </td>
        </tr>
      </table>`;
  } else if (cronHealth.healthy) {
    cronSection = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:10px 16px;">
            <span style="font-size:13px;font-weight:600;color:#166534;">All ${cronHealth.jobsTracked} scheduled jobs reported in on time.</span>
          </td>
        </tr>
      </table>`;
  } else {
    cronSection = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td style="background:#fef2f2;border:1px solid #dc2626;border-radius:6px;padding:12px 16px;">
            <div style="font-size:14px;font-weight:700;color:#dc2626;margin-bottom:8px;">${cronHealth.overdue.length} of ${cronHealth.jobsTracked} scheduled job${cronHealth.overdue.length === 1 ? " has" : "s have"} not reported in</div>
            <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
              <tbody>${overdueRows}</tbody>
            </table>
          </td>
        </tr>
      </table>`;
  }

  // ── Revenue section ──────────────────────────────────────────────────────────
  const revenueRows = revenueBreakdown
    .map((r) => {
      const label = escapeHtml(
        r.type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      );
      return `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${label}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;text-align:right;">${r.count}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;text-align:right;font-weight:600;">${fmtUsd(r.total)}</td>
        </tr>`;
    })
    .join("");

  const revenueSection = `
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:8px;">
      <tr>
        <td style="background:#111827;border-radius:6px;padding:14px 16px;text-align:center;">
          <div style="font-size:26px;font-weight:700;color:#ffffff;">${fmtUsd(totalRevenue)}</div>
          <div style="font-size:11px;color:#9ca3af;margin-top:3px;text-transform:uppercase;letter-spacing:0.5px;">Total Collected Yesterday</div>
        </td>
      </tr>
    </table>
    ${
      revenueBreakdown.length > 0
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Type</th>
                <th style="padding:8px 10px;text-align:right;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Count</th>
                <th style="padding:8px 10px;text-align:right;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Amount</th>
              </tr>
            </thead>
            <tbody>${revenueRows}</tbody>
          </table>`
        : `<p style="font-size:13px;color:#6b7280;margin:8px 0 0 0;">No completed payments recorded yesterday.</p>`
    }`;

  // ── Bookings section ──────────────────────────────────────────────────────────
  const bookingRows = bookings
    .map(
      (b, i) => `
      <tr style="background:${i % 2 === 0 ? "#ffffff" : "#f9fafb"};">
        <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#111827;font-weight:600;">${escapeHtml(b.customerName)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(b.instructorName)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(b.classType)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;white-space:nowrap;">${escapeHtml(b.classDate)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(b.location)}</td>
      </tr>`
    )
    .join("");

  const bookingsSection =
    bookings.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Customer</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Instructor</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Class</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Date</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Location</th>
            </tr>
          </thead>
          <tbody>${bookingRows}</tbody>
        </table>`
      : `<p style="font-size:13px;color:#6b7280;margin:0;">No bookings recorded yesterday.</p>`;

  // ── Class requests section ────────────────────────────────────────────────────
  const classRequestRows = classRequests
    .map((cr, i) => {
      const statusColor =
        cr.status === "approved" || cr.status === "instructor_assigned"
          ? "#16a34a"
          : cr.status === "rejected"
          ? "#dc2626"
          : "#d97706";
      return `
        <tr style="background:${i % 2 === 0 ? "#ffffff" : "#f9fafb"};">
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#111827;font-weight:600;">${escapeHtml(cr.requesterName)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(cr.classType)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;white-space:nowrap;">${escapeHtml(cr.preferredDate)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;text-transform:capitalize;">${escapeHtml(cr.timeOfDay)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;text-align:center;">${cr.groupSize}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(cr.city)}, ${escapeHtml(cr.state)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:${statusColor};font-weight:600;text-transform:capitalize;">${escapeHtml(cr.status.replace(/_/g, " "))}</td>
        </tr>`;
    })
    .join("");

  const classRequestsSection =
    classRequests.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Requester</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Class</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Req. Date</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Time</th>
              <th style="padding:8px 10px;text-align:center;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Group</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Location</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Status</th>
            </tr>
          </thead>
          <tbody>${classRequestRows}</tbody>
        </table>`
      : `<p style="font-size:13px;color:#6b7280;margin:0;">No class requests received yesterday.</p>`;

  // ── Contact submissions section ───────────────────────────────────────────────
  const contactList = contactSubmissions
    .map(
      (c) =>
        `<li style="padding:5px 0;font-size:14px;color:#374151;border-bottom:1px solid #f3f4f6;">
          <strong>${escapeHtml(c.name)}</strong>
          <span style="color:#6b7280;font-size:13px;"> &mdash; ${escapeHtml(c.inquiryType)}</span>
        </li>`
    )
    .join("");

  const contactSection =
    contactSubmissions.length > 0
      ? `<ul style="list-style:none;margin:0;padding:0;">${contactList}</ul>`
      : `<p style="font-size:13px;color:#6b7280;margin:0;">No contact form submissions yesterday.</p>`;

  // ── Today's schedule section ──────────────────────────────────────────────────
  const todayClassRows = todayClasses
    .map((c, i) => {
      const fillPct = c.maxCapacity > 0 ? c.enrolled / c.maxCapacity : 0;
      const fillColor =
        fillPct >= 1 ? "#dc2626" : fillPct >= 0.8 ? "#d97706" : "#16a34a";
      return `
        <tr style="background:${i % 2 === 0 ? "#ffffff" : "#f9fafb"};">
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;white-space:nowrap;">${escapeHtml(c.startsAt)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#111827;font-weight:600;">${escapeHtml(c.classType)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(c.instructorName)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:#374151;">${escapeHtml(c.location)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:13px;color:${fillColor};font-weight:600;text-align:center;">${c.enrolled}&thinsp;/&thinsp;${c.maxCapacity}</td>
        </tr>`;
    })
    .join("");

  const todayScheduleSection =
    todayClasses.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Time (ET)</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Class</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Instructor</th>
              <th style="padding:8px 10px;text-align:left;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Location</th>
              <th style="padding:8px 10px;text-align:center;color:#374151;font-weight:600;border-bottom:2px solid #e5e7eb;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;">Enrolled</th>
            </tr>
          </thead>
          <tbody>${todayClassRows}</tbody>
        </table>`
      : `<p style="font-size:13px;color:#6b7280;margin:0;">No classes scheduled for today.</p>`;

  // ── Invoices & new customers ──────────────────────────────────────────────────
  const outstandingFmt = fmtUsd(outstandingInvoicesTotal);
  const outstandingColor = outstandingInvoicesCount > 0 ? "#d97706" : "#374151";

  return {
    subject: `Daily Summary — ${dateLabel}`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Daily Operations Summary</h1>
      <p style="font-size:14px;color:#6b7280;margin-top:0;margin-bottom:24px;">${escapeHtml(dateLabel)}</p>

      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;">
        <tr>
          <td align="center">
            <a href="${safeAdminUrl}" style="display:inline-block;background:#dc2626;color:#ffffff;font-weight:700;padding:12px 32px;border-radius:6px;text-decoration:none;font-size:15px;letter-spacing:0.2px;">Go to Admin Dashboard &rarr;</a>
          </td>
        </tr>
      </table>

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:0 0 24px 0;" />

      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px 0;">Yesterday&rsquo;s Revenue</h2>
      ${revenueSection}

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px 0;">New Bookings <span style="font-weight:400;color:#6b7280;">(${bookings.length})</span></h2>
      ${bookingsSection}

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px 0;">Customer Requests <span style="font-weight:400;color:#6b7280;">(${classRequests.length})</span></h2>
      ${classRequestsSection}

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px 0;">Contact Form Submissions <span style="font-weight:400;color:#6b7280;">(${contactSubmissions.length})</span></h2>
      ${contactSection}

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

      <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 12px 0;">Today&rsquo;s Schedule <span style="font-weight:400;color:#6b7280;">(${todayClasses.length}&thinsp;class${todayClasses.length === 1 ? "" : "es"})</span></h2>
      ${todayScheduleSection}

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

      <table role="presentation" cellpadding="0" cellspacing="8" style="width:100%;">
        <tr>
          <td style="width:50%;padding-right:10px;vertical-align:top;">
            <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 10px 0;">Invoices</h2>
            <p style="font-size:13px;color:#374151;margin:0 0 5px 0;">New sent yesterday: <strong>${newInvoicesCount}</strong></p>
            <p style="font-size:13px;color:#374151;margin:0 0 5px 0;">Outstanding unpaid: <strong style="color:${outstandingColor};">${outstandingInvoicesCount}</strong>${outstandingInvoicesCount > 0 ? ` <span style="color:#6b7280;">(${outstandingFmt} total)</span>` : ""}</p>
            <p style="font-size:13px;color:#374151;margin:0;">Pending class approvals: <strong style="color:${pendingClassApprovalsCount > 0 ? "#d97706" : "#374151"};">${pendingClassApprovalsCount}</strong></p>
          </td>
          <td style="width:50%;padding-left:10px;vertical-align:top;">
            <h2 style="font-size:16px;font-weight:700;color:#111827;margin:0 0 10px 0;">New Customers</h2>
            <p style="font-size:26px;font-weight:700;color:#111827;margin:0;">${newCustomersCount}</p>
            <p style="font-size:13px;color:#6b7280;margin:2px 0 0 0;">new registrations yesterday</p>
          </td>
        </tr>
      </table>

      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 16px 0;" />

      <p style="font-size:12px;font-weight:700;color:#6b7280;margin:0 0 10px 0;text-transform:uppercase;letter-spacing:0.5px;">System checks</p>
      <p style="font-size:12px;color:#9ca3af;margin:0 0 12px 0;line-height:1.5;">Automated technical monitoring. Nothing here needs action from most admins &mdash; if something is wrong it will say so plainly.</p>
      ${healthSection}
      ${cronSection}
    `),
  };
}

// ── 36. Team booking — staff share link + employee signup confirmation ────────

/**
 * Sent to the staff member who just created a team/corporate booking, as their
 * own record of the booking and a copy of the link.
 *
 * The contact receives the link automatically (teamContactShareLinkEmail), so
 * this is confirmation rather than an instruction to forward anything.
 *
 * Triggered by: POST /api/team-bookings.
 * @param staffFirstName    - First name of the staff member who created it.
 * @param companyName       - The company the booking is for.
 * @param contactName       - The company's contact person.
 * @param className         - Name of the class type.
 * @param startsAt          - ISO datetime string of the session start.
 * @param locationName      - Venue name.
 * @param shareUrl          - Full public /team/<token> URL.
 * @param paymentMode       - Which of the three payment modes applies.
 * @param priceLabel        - Human-readable price, e.g. "$1,200.00 total" or "$80.00 per seat".
 * @param invoiceNumber     - Invoice raised in flat company mode, else null.
 * @param pendingApproval   - True when the class still needs approval before the link accepts signups.
 */
export function teamBookingCreatedEmail({
  staffFirstName,
  companyName,
  contactName,
  className,
  startsAt,
  locationName,
  shareUrl,
  paymentMode,
  priceLabel,
  invoiceNumber,
  pendingApproval,
}: {
  staffFirstName: string | null;
  companyName: string;
  contactName: string;
  className: string;
  startsAt: string;
  locationName: string;
  shareUrl: string;
  paymentMode: "company" | "per_seat" | "company_per_signup";
  priceLabel: string;
  invoiceNumber: string | null;
  pendingApproval: boolean;
}): EmailContent {
  const safeStaff   = escapeHtml(staffFirstName?.trim() ?? "there");
  const safeCompany = escapeHtml(companyName.trim());
  const safeContact = escapeHtml(contactName.trim());
  const safeClass   = escapeHtml(className.trim());
  const safeLoc     = escapeHtml(locationName.trim());
  const safeUrl     = escapeHtml(shareUrl);
  const safePrice   = escapeHtml(priceLabel);

  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  const paymentNote =
    paymentMode === "company"
      ? `<p style="font-size:14px;color:#374151;">${safeCompany} is being invoiced for the full amount${
          invoiceNumber ? ` (invoice <strong>${escapeHtml(invoiceNumber)}</strong>)` : ""
        }. Employees sign up free through the link — they can do so before the invoice is paid.</p>`
      : paymentMode === "company_per_signup"
        ? `<p style="font-size:14px;color:#374151;">${safeCompany} is billed ${safePrice}. Employees sign up free, and the invoice is raised after the class for however many people signed up. You can also raise it early from the class page at any time.</p>`
        : `<p style="font-size:14px;color:#374151;">Each employee pays ${safePrice} when they sign up.</p>`;

  // What the contact has (or has not yet) received. The link is mailed to them
  // automatically, so the staff copy exists to say which of those happened.
  const contactNote = pendingApproval
    ? `<p style="font-size:13px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:10px 12px;">This class needs manager approval before the link accepts signups, so ${safeContact} has not been emailed yet. The link is sent to them automatically the moment it is approved.</p>`
    : `<p style="font-size:14px;color:#374151;">${safeContact} has been emailed the signup link already. Your copy is below if you need to send it again.</p>`;

  return {
    subject: `Team booking created — ${companyName.trim()} (${formattedDate})`,
    html: wrapEmail(`
      <h1>Team Booking Created</h1>
      <p>Hi ${safeStaff},</p>
      <p>The corporate booking for <strong>${safeCompany}</strong> is set up.</p>
      ${contactNote}
      <table cellpadding="6" style="margin:16px 0;">
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Company</td><td><strong>${safeCompany}</strong></td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Contact</td><td>${safeContact}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Class</td><td>${safeClass}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Date</td><td>${formattedDate}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Time</td><td>${formattedTime} ET</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Location</td><td>${safeLoc}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Pricing</td><td>${safePrice}</td></tr>
      </table>
      <p style="margin:20px 0;"><a href="${safeUrl}" style="background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;display:inline-block;">Open the signup page</a></p>
      <p style="font-size:13px;color:#6b7280;word-break:break-all;">${safeUrl}</p>
      ${paymentNote}
      <p style="font-size:13px;color:#6b7280;">Anyone with this link can sign up, so only share it with the company contact. The same page shows them who has signed up so far.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

/**
 * Sent to the company contact with the signup link for their team's class.
 *
 * This is the mail that used to be a manual step: staff copied the link out of
 * the admin UI and sent it themselves, which could simply be forgotten. It goes
 * out automatically when the booking is created, or when the class is approved
 * if it was not approved yet (an unapproved link turns signups away).
 *
 * Triggered by: sendContactShareLink (POST /api/team-bookings, and the approve
 * actions on /admin/sessions/[id] and the approvals queue).
 *
 * @param contactName     - The company's contact person, who receives this.
 * @param companyName     - Their company.
 * @param className       - Name of the class type.
 * @param startsAt        - ISO datetime string of the session start.
 * @param locationName    - Venue name.
 * @param locationAddress - Full street address, already joined.
 * @param shareUrl        - Full public /team/<token> URL for their people.
 * @param paymentMode     - Which of the three payment modes applies.
 * @param pricePerSeat    - What each employee pays in per_seat mode, else null.
 * @param priceLabel      - Human-readable price for the company's own reference.
 * @param supportPhone    - Number to call with questions: the instructor's.
 */
export function teamContactShareLinkEmail({
  contactName,
  companyName,
  className,
  startsAt,
  locationName,
  locationAddress,
  shareUrl,
  paymentMode,
  pricePerSeat,
  priceLabel,
  supportPhone,
}: {
  contactName: string;
  companyName: string;
  className: string;
  startsAt: string;
  locationName: string;
  locationAddress: string;
  shareUrl: string;
  paymentMode: "company" | "per_seat" | "company_per_signup";
  pricePerSeat: number | null;
  priceLabel: string;
  supportPhone: string;
}): EmailContent {
  const safeContact = escapeHtml(contactName.trim());
  const safeCompany = escapeHtml(companyName.trim());
  const safeClass   = escapeHtml(className.trim());
  const safeLoc     = escapeHtml(locationName.trim());
  const safeAddress = escapeHtml(locationAddress.trim());
  const safeUrl     = escapeHtml(shareUrl);
  const safePrice   = escapeHtml(priceLabel);
  const safePhone   = escapeHtml(supportPhone.trim());

  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  // What the contact's own people will experience when they open the link.
  const costNote =
    paymentMode === "per_seat"
      ? `<p style="font-size:14px;color:#374151;">Each person pays $${(pricePerSeat ?? 0).toFixed(
          2
        )} for themselves when they sign up.</p>`
      : paymentMode === "company_per_signup"
        ? `<p style="font-size:14px;color:#374151;">Your people sign up at no cost to them. ${safeCompany} is invoiced ${safePrice} after the class, based on how many signed up.</p>`
        : `<p style="font-size:14px;color:#374151;">Your people sign up at no cost to them. ${safeCompany} is invoiced separately for the class.</p>`;

  return {
    subject: `Your team's ${className.trim()} signup link (${formattedDate})`,
    html: wrapEmail(`
      <h1>Your Team's Signup Link</h1>
      <p>Hi ${safeContact},</p>
      <p>Your ${safeClass} class for <strong>${safeCompany}</strong> is booked. Share the link below with the people you want to attend, and they can each reserve their own spot.</p>
      <table cellpadding="6" style="margin:16px 0;">
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Class</td><td><strong>${safeClass}</strong></td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Date</td><td>${formattedDate}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Time</td><td>${formattedTime} ET</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Location</td><td>${safeLoc}${
          safeAddress ? `<br><span style="color:#6b7280;font-size:13px;">${safeAddress}</span>` : ""
        }</td></tr>
      </table>
      <p style="margin:20px 0;"><a href="${safeUrl}" style="background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;display:inline-block;">Open the signup page</a></p>
      <p style="font-size:13px;color:#6b7280;word-break:break-all;">${safeUrl}</p>
      ${costNote}
      <p style="font-size:14px;color:#374151;">The same page shows you who has signed up so far, so you can check the list at any time.</p>
      <p style="font-size:13px;color:#6b7280;">Anyone with this link can sign up for the class, so please only share it inside your organization.</p>
      <p style="font-size:14px;color:#374151;">Questions? Call ${safePhone}.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

/**
 * Sent to an employee who just reserved their spot through a team link.
 * Triggered by: POST /api/team-bookings/[share_token]/signup.
 * @param firstName         - Employee's first name.
 * @param companyName       - The company that arranged the class.
 * @param className         - Name of the class type.
 * @param startsAt          - ISO datetime string of the session start.
 * @param locationName      - Venue name.
 * @param locationAddress   - Street address.
 * @param locationCity      - City.
 * @param locationState     - State.
 * @param locationZip       - ZIP code.
 * @param amountPaid        - What this employee paid. 0 when the company covers it.
 * @param companyPaid       - True when the company is covering the cost.
 * @param instructorName    - Assigned instructor, when known.
 * @param cancellationPhone - Number to call to cancel — the instructor's when they created the booking.
 */
export function teamSignupConfirmationEmail({
  firstName,
  companyName,
  className,
  startsAt,
  locationName,
  locationAddress,
  locationCity,
  locationState,
  locationZip,
  amountPaid,
  companyPaid,
  instructorName,
  cancellationPhone,
}: {
  firstName: string | null;
  companyName: string;
  className: string;
  startsAt: string;
  locationName: string;
  locationAddress: string;
  locationCity: string;
  locationState: string;
  locationZip: string;
  amountPaid: number;
  companyPaid: boolean;
  instructorName: string | null;
  cancellationPhone: string;
}): EmailContent {
  const safeFirst   = escapeHtml(firstName?.trim() ?? "there");
  const safeCompany = escapeHtml(companyName.trim());
  const safeClass   = escapeHtml(className.trim());
  const safeLoc     = escapeHtml(locationName.trim());
  const safePhone   = escapeHtml(cancellationPhone.trim());

  const addressLine = [locationAddress, locationCity, locationState, locationZip]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");
  const safeAddress = escapeHtml(addressLine);

  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  const paymentRow = companyPaid
    ? `<tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Cost to you</td><td><strong>Nothing — ${safeCompany} has covered this class.</strong></td></tr>`
    : `<tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Paid</td><td><strong>$${amountPaid.toFixed(2)}</strong></td></tr>`;

  const instructorRow = instructorName
    ? `<tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Instructor</td><td>${escapeHtml(instructorName.trim())}</td></tr>`
    : "";

  return {
    subject: `You're signed up — ${className.trim()} on ${formattedDate}`,
    html: wrapEmail(`
      <h1>Your Spot Is Reserved</h1>
      <p>Hi ${safeFirst},</p>
      <p>You're signed up for the CPR class arranged by <strong>${safeCompany}</strong>. Here are the details:</p>
      <table cellpadding="6" style="margin:16px 0;">
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Class</td><td><strong>${safeClass}</strong></td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Date</td><td>${formattedDate}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Time</td><td>${formattedTime} ET</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Location</td><td>${safeLoc}${safeAddress ? `<br /><span style="color:#6b7280;font-size:13px;">${safeAddress}</span>` : ""}</td></tr>
        ${instructorRow}
        ${paymentRow}
      </table>
      <p style="font-size:14px;color:#374151;">Please arrive about 10 minutes early so we can check you in and start on time.</p>
      <p style="font-size:14px;color:#374151;">Need to cancel or change your spot? Give us a call at <a href="tel:${safePhone.replace(/[^0-9+]/g, "")}">${safePhone}</a> — cancellations are handled by phone so we can help you find another date.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 37. Team booking has no invoice — super admin alert ───────────────────────

/** One uninvoiced company-mode team booking, as listed in the alert email. */
export interface TeamInvoiceAlertBooking {
  teamBookingId: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  /** Flat total the company owes, in dollars. */
  totalPrice: number;
  /** ISO instant the booking row was created. */
  createdAt: string;
  /** ISO datetime of the class, when known — drives the urgency line. */
  classDate: string | null;
  /** Most recent failure reason, when one is known. */
  lastError: string | null;
}

/**
 * Sent to all super_admins when a company-paid team booking exists with no
 * invoice attached — money the business has agreed to bill but has not billed.
 *
 * This is the feature's health signal (CLAUDE.md §6). Invoice creation is
 * non-fatal at booking time by design, so its failure mode is pure silence:
 * the class is created, the confirmation email goes out, and nothing indicates
 * the invoice never happened. Two real bookings were lost this way before the
 * alert existed.
 *
 * Triggered by: lib/team-bookings.ts — immediately at booking time, and daily
 * from POST /api/team-bookings/retry-invoices after a failed retry.
 *
 * @param bookings - Uninvoiced bookings to list, newest first.
 * @param trigger  - 'booking' when raised at creation time, 'sweep' from the
 *                   daily retry job; changes the explanatory wording only.
 * @param baseUrl  - App base URL for the admin link.
 */
export function teamInvoiceMissingAdminEmail({
  bookings,
  trigger,
  baseUrl,
}: {
  bookings: TeamInvoiceAlertBooking[];
  trigger: "booking" | "sweep";
  baseUrl: string;
}): EmailContent {
  const totalAtRisk = bookings.reduce((sum, b) => sum + (Number(b.totalPrice) || 0), 0);

  const rows = bookings
    .map((booking) => {
      const amount = (Number(booking.totalPrice) || 0).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
      });
      const ageDays = Math.max(
        0,
        Math.floor((Date.now() - new Date(booking.createdAt).getTime()) / 86_400_000)
      );
      const classLabel = booking.classDate
        ? new Date(booking.classDate).toLocaleDateString("en-US", {
            timeZone: "UTC",
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "—";
      const cell =
        "padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;";
      return `
        <tr>
          <td style="${cell}">${escapeHtml(booking.companyName)}</td>
          <td style="${cell}">${escapeHtml(booking.contactName)}<br /><span style="color:#6b7280;font-size:12px;">${escapeHtml(booking.contactEmail)}</span></td>
          <td style="${cell}"><strong>${amount}</strong></td>
          <td style="${cell}">${classLabel}</td>
          <td style="${cell}">${ageDays}d</td>
          <td style="${cell}">${booking.lastError ? escapeHtml(booking.lastError) : "—"}</td>
        </tr>`;
    })
    .join("");

  const intro =
    trigger === "booking"
      ? `A company-paid team booking was just created, but its invoice could not be raised. The class and the signup link exist and the contact has been told the class is booked — nobody has been asked to pay.`
      : `These company-paid team bookings still have no invoice attached. The daily sweep retried them and could not raise one, so they need a look by hand.`;

  const headerCell =
    "padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;";

  return {
    subject: `Action needed: ${bookings.length} team booking${
      bookings.length === 1 ? "" : "s"
    } not invoiced (${totalAtRisk.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    })})`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Team Booking Not Invoiced</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">${intro}</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:20px;">
        <thead>
          <tr style="background:#fef2f2;">
            <th style="${headerCell}">Company</th>
            <th style="${headerCell}">Contact</th>
            <th style="${headerCell}">Owed</th>
            <th style="${headerCell}">Class date</th>
            <th style="${headerCell}">Age</th>
            <th style="${headerCell}">Last error</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <p style="margin:24px 0;">
        <a href="${escapeHtml(baseUrl)}/admin/invoices"
           style="display:inline-block;background:#dc2626;color:white;padding:14px 28px;border-radius:6px;text-decoration:none;font-size:16px;font-weight:700;">
          Retry Invoice →
        </a>
      </p>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        The Invoices page lists these above the invoice table with a one-click retry, and each
        booking&rsquo;s class page carries the same button. Retrying is safe — it re-checks the
        booking first and will not raise a second invoice. If a row says an invoice was raised
        but not linked, do NOT retry it: the company would be billed twice. Check PayPal for an
        unsent draft before raising a new invoice by hand.
      </p>
    `),
  };
}

// ── 38. Team booking class updated — notify people already signed up ──────────

/**
 * Sent to one person already signed up for a team-booking class when the class
 * itself changes: certification, date/time, or location.
 *
 * Team-booking classes can be edited by their instructor or a manager at any
 * time, including after signups exist, with no re-approval step in between
 * (unlike an ordinary class, which drops back to pending_approval and off the
 * public schedule on any edit). This email is what replaces that review step
 * for the people it actually affects: whoever already has a seat gets the
 * corrected details the moment the change is saved, rather than finding out on
 * class day.
 *
 * Triggered by: notifyTeamClassUpdated() in lib/team-bookings.ts, called from
 * updateSession() in app/(admin)/admin/sessions/[id]/actions.ts whenever the
 * saved class type, start time, end time, or location differs from what was
 * there before.
 *
 * @param firstName       - The attendee's first name.
 * @param companyName     - The company that arranged the class.
 * @param className       - The class's new (post-edit) class type name.
 * @param startsAt        - The class's new floating wall-clock start time.
 * @param locationName    - The class's new venue name.
 * @param locationAddress - The class's new full street address, already joined.
 */
export function teamClassUpdatedEmail({
  firstName,
  companyName,
  className,
  startsAt,
  locationName,
  locationAddress,
}: {
  firstName: string | null;
  companyName: string;
  className: string;
  startsAt: string;
  locationName: string;
  locationAddress: string;
}): EmailContent {
  const safeFirst   = escapeHtml(firstName?.trim() ?? "there");
  const safeCompany = escapeHtml(companyName.trim());
  const safeClass   = escapeHtml(className.trim());
  const safeLoc     = escapeHtml(locationName.trim());
  const safeAddress = escapeHtml(locationAddress.trim());

  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  return {
    subject: `Updated: your ${className.trim()} class details have changed`,
    html: wrapEmail(`
      <h1>Your Class Details Have Changed</h1>
      <p>Hi ${safeFirst},</p>
      <p>The CPR class arranged by <strong>${safeCompany}</strong> that you signed up for has been
      updated. Here are the current, correct details:</p>
      <table cellpadding="6" style="margin:16px 0;">
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Class</td><td><strong>${safeClass}</strong></td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Date</td><td>${formattedDate}</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Time</td><td>${formattedTime} ET</td></tr>
        <tr><td style="color:#6b7280;font-size:14px;padding-right:16px;">Location</td><td>${safeLoc}${
          safeAddress ? `<br /><span style="color:#6b7280;font-size:13px;">${safeAddress}</span>` : ""
        }</td></tr>
      </table>
      <p style="font-size:14px;color:#374151;">Your spot is still reserved: there is nothing you need
      to do. Please double-check these details against your calendar.</p>
      <p style="font-size:14px;color:#374151;">If the new date or time no longer works for you, give us a
      call so we can help you find another option.</p>
      <p>- The SuperHeroCPR Team</p>
    `),
  };
}

// ── 39. Team class updated — some attendees could not be notified ─────────────

/**
 * Sent to every active super_admin when notifyTeamClassUpdated() could not
 * reach one or more attendees after a team-booking class changed.
 *
 * This is the entire safety net for unrestricted team-booking editing: nothing
 * else tells anyone that a signed-up attendee never learned their class became
 * a different one. Lists exactly who was missed and why (no address on file,
 * or Resend rejected the send), because the fix is a human calling or texting
 * them, not a retry, since nothing here retries automatically.
 *
 * Triggered by: notifyTeamClassUpdateFailed() in lib/team-bookings.ts.
 *
 * @param companyName - The company that arranged the class.
 * @param className   - The class's new (post-edit) class type name.
 * @param startsAt    - The class's new floating wall-clock start time.
 * @param failures    - Who was not reached and why, one entry per attendee.
 */
export function teamClassUpdateFailedAdminEmail({
  companyName,
  className,
  startsAt,
  failures,
}: {
  companyName: string;
  className: string;
  startsAt: string;
  failures: { attendee: string; reason: string }[];
}): EmailContent {
  const safeCompany = escapeHtml(companyName.trim());
  const safeClass = escapeHtml(className.trim());
  const formattedDate = formatClassDate(startsAt);
  const formattedTime = formatClassTime(startsAt);

  const rows = failures
    .map(
      (f) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${escapeHtml(f.attendee)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${escapeHtml(f.reason)}</td>
        </tr>`
    )
    .join("");

  const headerCell =
    "padding:8px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #fecaca;";

  return {
    subject: `Action needed: ${failures.length} ${
      failures.length === 1 ? "person" : "people"
    } not told about a class change (${companyName.trim()})`,
    html: wrapEmail(`
      <h1 style="font-size:22px;font-weight:700;color:#111827;margin-bottom:4px;">Some Attendees Were Not Notified</h1>
      <p style="font-size:14px;color:#6b7280;margin-bottom:24px;">
        The <strong>${safeClass}</strong> class arranged by <strong>${safeCompany}</strong> was just
        changed to ${formattedDate} at ${formattedTime} ET (or a different location), and the automatic
        email telling people about it did not reach everyone below. Nothing retries this
        automatically: please contact them directly.
      </p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:20px;">
        <thead>
          <tr style="background:#fef2f2;">
            <th style="${headerCell}">Attendee</th>
            <th style="${headerCell}">Why it failed</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#9ca3af;">
        Everyone not listed here was emailed successfully. This alert only covers the class's
        certification, date, time, and location changing; capacity, discount, and notes changes
        never trigger a notification.
      </p>
    `),
  };
}
