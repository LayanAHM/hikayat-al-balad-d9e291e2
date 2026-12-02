import { useState, type FormEvent } from 'react';
import { Star, CheckCircle2 } from 'lucide-react';
import type { LanguageCode } from '../types';
import type { UIStrings } from '../data/i18n';
import { formatNumber } from '../utils/numberFormat';
import { submitRating } from '../backend';

interface EndTourScreenProps {
  lang: LanguageCode;
  t: UIStrings;
  visitedCount: number;
  totalCount: number;
  authToken: string | null;
  userId: string;
  onBackToShelf: () => void;
}

export function EndTourScreen({
  lang,
  t,
  visitedCount,
  totalCount,
  userId,
  onBackToShelf,
}: EndTourScreenProps) {
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRating = hoverRating || rating;
  const showCommentBox = rating > 0 && rating <= 3;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) return;
    setError(null);
    setSubmitting(true);
    try {
      await submitRating(userId, rating, showCommentBox ? comment : null);
      setSubmitted(true);
    } catch {
      setError('Connection error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 pb-24 pt-8 sm:px-6 md:pb-14">
      <div className="rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-6 text-center shadow-xs sm:p-8 dark:border-[#382b20] dark:bg-[#211a14]">
        {submitted ? (
          <div>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#228268]/15 text-[#228268] dark:bg-[#228268]/30 dark:text-[#78d2b8]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="font-display mt-4 text-2xl font-bold text-[#5D3A21] dark:text-[#E2C29A]">
              {t.thankYouTitle}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#62503f] dark:text-[#c7b7a3]">
              {t.thankYouDesc}
            </p>
            <button
              type="button"
              onClick={onBackToShelf}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#228268] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1a6853]"
            >
              {t.backToLandmarksBtn}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <h1 className="font-display text-2xl font-bold text-[#5D3A21] sm:text-3xl dark:text-[#E2C29A]">
              {t.endTourTitle}
            </h1>
            <p className="mt-2 text-sm text-[#62503f] dark:text-[#c7b7a3]">{t.endTourSubtitle}</p>

            <p className="mt-3 text-xs font-semibold text-[#228268] tabular-nums dark:text-[#58c4a5]">
              {t.visitedCountLabel
                .replace('{done}', formatNumber(lang, visitedCount))
                .replace('{total}', formatNumber(lang, totalCount))}
            </p>

            <div className="mt-6 border-t border-[#e8decb] pt-6 dark:border-[#35291f]">
              <p className="text-sm font-semibold text-[#2a1d13] dark:text-[#f3eadc]">
                {t.rateExperience}
              </p>

              <div className="mt-4 flex items-center justify-center gap-2" dir="ltr">
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= activeRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      aria-label={`${star} stars`}
                      className="flex h-12 w-12 items-center justify-center rounded-xl transition-transform hover:scale-110"
                    >
                      <Star
                        className={`h-8 w-8 transition-colors ${
                          filled
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-[#cbbba2] dark:text-[#554434]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Optional comment ONLY if rating <= 3 */}
              {showCommentBox && (
                <div className="mt-5 text-start">
                  <label className="mb-1.5 block text-xs font-medium text-[#4b3827] dark:text-[#d9cbb7]">
                    {t.commentImproveLabel}
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={t.commentImprovePlaceholder}
                    className="w-full rounded-xl border border-[#d6c9b3] bg-[#faf6ee] p-3 text-sm text-[#2a1d13] outline-none focus:border-[#228268] dark:border-[#423326] dark:bg-[#19130e] dark:text-[#f3eadc]"
                  />
                </div>
              )}

              {error && (
                <p className="mt-3 text-xs text-red-700 dark:text-red-400">{error}</p>
              )}

              <button
                type="submit"
                disabled={rating === 0 || submitting}
                className="mt-6 flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#228268] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1a6853] disabled:opacity-45"
              >
                {t.submitRatingBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
