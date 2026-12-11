import React, { useState } from 'react';
import { ChevronUp, ChevronDown, Check, ArrowRight, Clock } from 'lucide-react';
import { PricingBreakdown } from '../../lib/pricing';

interface PriceSummaryBarProps {
  pricing: PricingBreakdown;
  currentStep: number;
  totalSteps: number;
  onNextStep: () => void;
  onPrevStep: () => void;
  isSubmitting?: boolean;
  canSubmit?: boolean;
  showCommission?: boolean;
}

export const PriceSummaryBar: React.FC<PriceSummaryBarProps> = ({
  pricing,
  currentStep,
  totalSteps,
  onNextStep,
  onPrevStep,
  isSubmitting = false,
  canSubmit = true,
  showCommission = false
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const isFinalStep = currentStep === totalSteps;
  const isButtonDisabled = isSubmitting || (isFinalStep && !canSubmit);
  const extraNonPrioritySurcharges = Math.max(0, pricing.surchargesTotal - (pricing.prioritySurchargeAmount || 0));

  return (
    <div className="sticky bottom-0 z-30 bg-[#2b231e] text-[#f7f2ea] border-t border-[#b88a56]/40 shadow-2xl transition-all">
      {isExpanded && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 border-b border-[#42362f] bg-[#221c18] text-xs space-y-2">
          <div className="flex justify-between items-center text-[#d8b082] font-semibold text-sm border-b border-[#42362f] pb-1.5">
            <span>Dettaglio Preventivo in Tempo Reale</span>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="text-[#f7f2ea] hover:text-[#d8b082] p-1 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 pt-1">
            <div className="flex justify-between">
              <span className="text-[#a69687]">Album Base, Carta &amp; Pagine:</span>
              <span className="font-semibold tabular-nums">€{pricing.albumTotal.toFixed(2)}</span>
            </div>

            {pricing.miniAlbumTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-[#a69687]">Mini Album Coordinati:</span>
                <span className="font-semibold tabular-nums">€{pricing.miniAlbumTotal.toFixed(2)}</span>
              </div>
            )}

            {pricing.packagingsTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-[#a69687]">Packaging &amp; Cofanetti:</span>
                <span className="font-semibold tabular-nums">€{pricing.packagingsTotal.toFixed(2)}</span>
              </div>
            )}

            {pricing.photoGroupsTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-[#a69687]">Gruppi Foto Singole:</span>
                <span className="font-semibold tabular-nums">€{pricing.photoGroupsTotal.toFixed(2)}</span>
              </div>
            )}

            {pricing.extrasTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-[#a69687]">Extra &amp; Lavorazioni Speciali:</span>
                <span className="font-semibold tabular-nums">€{pricing.extrasTotal.toFixed(2)}</span>
              </div>
            )}

            {pricing.layoutFee > 0 && (
              <div className="flex justify-between">
                <span className="text-[#a69687]">Servizio Impaginazione:</span>
                <span className="font-semibold tabular-nums">€{pricing.layoutFee.toFixed(2)}</span>
              </div>
            )}

            {pricing.prioritySurchargeAmount > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Supplemento Priorità:</span>
                <span className="font-semibold tabular-nums">+€{pricing.prioritySurchargeAmount.toFixed(2)}</span>
              </div>
            )}

            {extraNonPrioritySurcharges > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Maggiorazioni Attive:</span>
                <span className="font-semibold tabular-nums">+€{extraNonPrioritySurcharges.toFixed(2)}</span>
              </div>
            )}

            {pricing.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Sconto Applicato:</span>
                <span className="font-semibold tabular-nums">-€{pricing.discountAmount.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-[#8c7b6d]">
              <span>Di cui IVA inclusa:</span>
              <span className="tabular-nums">€{pricing.taxAmount.toFixed(2)}</span>
            </div>

            {showCommission && pricing.commissionAmount > 0 && (
              <div className="flex justify-between text-[#d8b082]">
                <span>Provvigione Fotografo Maturata:</span>
                <span className="tabular-nums">€{pricing.commissionAmount.toFixed(2)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {isFinalStep && (
        <div className="bg-[#3b2d22] border-b border-[#b88a56]/50 px-4 py-2 text-center">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#f7f2ea]">
            <Clock className="w-4 h-4 text-[#e6c08f] shrink-0" />
            <span>
              Il completamento dell&apos;ordine avverr&agrave; entro{' '}
              <strong className="text-[#e6c08f] uppercase">15 giorni lavorativi</strong>
            </span>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 text-left group cursor-pointer"
          >
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#a69687] flex items-center gap-1">
                <span>Totale Ordine</span>
                {isExpanded ? <ChevronDown className="w-3 h-3 text-[#d8b082]" /> : <ChevronUp className="w-3 h-3 text-[#d8b082]" />}
              </div>
              <div className="font-serif text-lg sm:text-2xl font-bold text-[#f7f2ea] tabular-nums">
                €{pricing.totalAmount.toFixed(2)}
              </div>
            </div>
          </button>

          {pricing.isPhotographerPrice && (
            <span className="hidden md:inline-block text-[11px] bg-[#4a3b30] text-[#d8b082] px-2 py-0.5 rounded font-medium border border-[#b88a56]/30">
              {pricing.appliedPriceListName || 'Listino B2B Fotografo'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {currentStep > 1 && (
            <button
              type="button"
              onClick={onPrevStep}
              className="px-3 sm:px-4 py-2 border border-[#5a493d] hover:bg-[#3d3129] text-[#e0d6cb] rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              Indietro
            </button>
          )}

          <button
            type="button"
            disabled={isButtonDisabled}
            onClick={onNextStep}
            className="px-4 sm:px-6 py-2 sm:py-2.5 bg-[#b88a56] hover:bg-[#a67a47] text-white rounded-md text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <span>Invio ordine in corso...</span>
            ) : isFinalStep ? (
              <>
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Conferma e Invia Ordine</span>
              </>
            ) : (
              <>
                <span>Avanti</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
