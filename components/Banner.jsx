'use client'
import React from 'react'
import toast from 'react-hot-toast';

export default function Banner() {

    const [isOpen, setIsOpen] = React.useState(true);

    const handleClaim = () => {
        setIsOpen(false);
        toast.success('Coupon copied to clipboard!');
        navigator.clipboard.writeText('NEW20');
    };

    return isOpen && (
        <div className="w-full px-6 py-1.5 font-semibold text-xs sm:text-sm text-white text-center bg-brand-500 border-b border-white/15">
            <div className='flex items-center justify-between max-w-7xl mx-auto'>
                <p className="flex items-center gap-2">
                    <span className="bg-brand-yellow text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">NEW20</span>
                    <span>Get 20% OFF on Your First Order!</span>
                </p>
                <div className="flex items-center space-x-4 sm:space-x-6">
                    <button onClick={handleClaim} type="button" className="font-bold text-slate-950 bg-brand-yellow hover:bg-white px-5 py-1.5 rounded-full text-xs transition max-sm:hidden">Claim Offer</button>
                    <button onClick={() => setIsOpen(false)} type="button" aria-label="Dismiss banner" className="font-normal text-white/90 hover:text-white py-1.5 rounded-full">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <rect y="12.532" width="17.498" height="2.1" rx="1.05" transform="rotate(-45.74 0 12.532)" fill="#fff" />
                            <rect x="12.533" y="13.915" width="17.498" height="2.1" rx="1.05" transform="rotate(-135.74 12.533 13.915)" fill="#fff" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
};