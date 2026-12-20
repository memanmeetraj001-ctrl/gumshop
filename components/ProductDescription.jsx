'use client'
import { ArrowRight, StarIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { getSafeImageUrl, handleImageError } from "@/lib/imageUtils"
import { sanitizeHtml } from "@/lib/sanitize"
import { getSeoCopyForProduct } from "@/lib/seoProductCopy"

const ProductDescription = ({ product }) => {

    const [selectedTab, setSelectedTab] = useState('Description')
    const seoCopy = getSeoCopyForProduct(product);
    const effectiveDescription = (product.description && product.description.trim().length >= 20)
        ? product.description
        : seoCopy.description;
    const effectiveBullets = (Array.isArray(product.bullets) && product.bullets.length > 0)
        ? product.bullets
        : ((Array.isArray(product.bulletPoints) && product.bulletPoints.length > 0) ? product.bulletPoints : seoCopy.bulletPoints);

    return (
        <div className="my-18 text-sm text-slate-600">

            {/* Tabs */}
            <div className="flex border-b border-slate-200 mb-6 max-w-2xl">
                {['Description', 'Specifications', 'Reviews'].map((tab, index) => (
                    <button className={`${tab === selectedTab ? 'border-b-[1.5px] font-semibold text-brand-500 border-brand-500' : 'text-slate-400'} px-3 py-2 font-medium transition`} key={index} onClick={() => setSelectedTab(tab)}>
                        {tab}
                    </button>
                ))}
            </div>

            {/* Description / Story Lander */}
            {selectedTab === "Description" && (
                <div className="max-w-3xl space-y-6 overflow-hidden max-w-full">
                    {product.bodyHtml ? (
                        <div 
                            className="prose prose-slate max-w-none text-slate-700 leading-relaxed overflow-hidden break-words [&_iframe]:w-full [&_iframe]:max-w-full [&_iframe]:aspect-video [&_iframe]:h-auto [&_table]:w-full [&_table]:max-w-full [&_table]:block [&_table]:overflow-x-auto [&_img]:max-w-full [&_img]:h-auto [&_h1]:text-2xl [&_h1]:font-black [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_li]:text-sm [&_p]:text-sm [&_p]:leading-relaxed [&_img]:rounded-2xl [&_img]:shadow-md [&_img]:my-4"
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(product.bodyHtml) }}
                        />
                    ) : (
                        <p className="max-w-2xl text-base leading-relaxed text-slate-700 whitespace-pre-line break-words">
                            {effectiveDescription}
                        </p>
                    )}

                    {effectiveBullets.length > 0 && (
                        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-2.5 max-w-2xl">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Product Highlights &amp; Specifications</h3>
                            <ul className="space-y-2">
                                {effectiveBullets.map((item, idx) => (
                                    <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                                        <span className="size-1.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {/* Specifications Tab */}
            {selectedTab === "Specifications" && (
                <div className="max-w-2xl space-y-4">
                    {effectiveBullets.length > 0 ? (
                        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Core Highlights</h4>
                            <div className="grid grid-cols-1 gap-2.5">
                                {effectiveBullets.map((item, idx) => (
                                    <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                                        <div className="size-1.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
                                        <span>{item}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <p className="text-xs text-slate-400 p-4 bg-slate-50 rounded-xl">Standard retail specifications apply.</p>
                    )}
                </div>
            )}

            {/* Reviews */}
            {selectedTab === "Reviews" && (
                <div className="flex flex-col gap-3 mt-8">
                    {Array.isArray(product.rating) && product.rating.length > 0 ? (
                        product.rating.map((item, index) => (
                            <div key={index} className="flex gap-5 mb-8 pb-6 border-b border-slate-100 last:border-0">
                                <img src={item.user?.image || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100"} alt="" className="size-10 rounded-full object-cover shrink-0" />
                                <div>
                                    <div className="flex items-center gap-1" >
                                        {Array(5).fill('').map((_, starIdx) => (
                                            <StarIcon key={starIdx} size={15} className='text-transparent' fill={(item.rating || 5) >= starIdx + 1 ? "#CE3A87" : "#E2E8F0"} />
                                        ))}
                                    </div>
                                    <p className="text-sm max-w-lg my-2 text-slate-700">{item.review}</p>
                                    <div className="flex items-center gap-2 text-xs text-slate-500">
                                        <span className="font-semibold text-slate-800">{item.user?.name || "Customer"}</span>
                                        <span>•</span>
                                        <span>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Verified Purchase'}</span>
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-100">
                            <p className="text-xs">No reviews submitted for this product yet.</p>
                        </div>
                    )}
                </div>
            )}

            {/* Store Page */}
            {product.store && (
                <div className="flex gap-3 mt-14">
                    <img 
                        src={getSafeImageUrl(product.store?.logo || "/placeholder.png")} 
                        alt={product.store?.name || "Store"} 
                        className="size-11 rounded-full ring ring-slate-400 object-cover" 
                        onError={(e) => handleImageError(e, 'avatar')}
                    />
                    <div>
                        <p className="font-medium text-slate-600">Product by {product.store?.name}</p>
                        <Link href={`/shop/${product.store?.username}`} className="flex items-center gap-1.5 text-green-500"> view store <ArrowRight size={14} /></Link>
                    </div>
                </div>
            )}
        </div>
    )
}

export default ProductDescription