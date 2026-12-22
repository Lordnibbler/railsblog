require 'rails_helper'

RSpec.describe 'Blog RSS feed', type: :request do
  it 'renders published posts with absolute links and RFC 822 dates' do
    post = create(:post, created_at: Time.zone.local(2024, 2, 5, 10, 30))
    create(:unpublished_post, user: post.user)

    get blog_posts_path(format: :rss)

    expect(response).to have_http_status(:ok)
    expect(response.media_type).to eq('application/rss+xml')

    document = Nokogiri::XML(response.body)
    items = document.css('channel > item')

    expect(document.at_css('channel > link').text).to eq('https://benradler.com/blog')
    expect(items.size).to eq(1)
    expect(items.first.at_css('title').text).to eq(post.title)
    expect(items.first.at_css('link').text).to eq('https://benradler.com/blog/2024/02/05/i-love-bacon')
    expect(items.first.at_css('pubDate').text).to eq(post.created_at.to_fs(:rfc822))
  end
end
